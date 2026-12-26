const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const ffmpeg = require("ffmpeg-static");
const sharp = require("sharp");
const app = express();
const PORT = process.env.PORT || 3000;
const DIR = __dirname;
const UPLOAD = path.join(DIR, "uploads");
const OUTPUT = path.join(DIR, "outputs");
[UPLOAD, OUTPUT].forEach(d => fs.mkdirSync(d, { recursive: true }));
const PHOTO_UPLOAD = path.join(DIR, "photo-uploads");
const PHOTO_OUTPUT = path.join(DIR, "photo-outputs");

[PHOTO_UPLOAD, PHOTO_OUTPUT].forEach(d =>
  fs.mkdirSync(d, { recursive: true })
);

app.use("/photo-outputs", express.static(PHOTO_OUTPUT, {
  maxAge: "1h"
}));
app.disable("x-powered-by");
app.use(express.static(path.join(DIR, "public")));
app.use("/outputs", express.static(OUTPUT, { maxAge: "1h" }));

const jobs = new Map();
const MAX_BYTES = 200 * 1024 * 1024;
const MAX_AGE = 6 * 60 * 60 * 1000;

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "");
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext || ".mp4"}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_, file, cb) => file.mimetype.startsWith("video/")
    ? cb(null, true) : cb(new Error("Unggah file video saja."))
});

function clamp(n, min, max) {
  n = Number(n);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
}
function removeLater(file) {
  setTimeout(() => fs.unlink(file, () => {}), MAX_AGE);
}
function parseTime(value) {
  if (!value || !value.includes(":")) return 0;
  const [h,m,s] = value.split(":");
  return (+h * 3600) + (+m * 60) + parseFloat(s || 0);
}

app.post("/api/enhance", upload.single("video"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Pilih video terlebih dahulu." });

  const heights = { "720":720, "1080":1080, "1440":1440, "2160":2160 };
  const resolution = String(req.body.resolution || "1080");
  if (!heights[resolution]) {
    fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: "Resolusi tidak valid." });
  }

  const sharpen = clamp(req.body.sharpen, 0, 100);
  const denoise = clamp(req.body.denoise, 0, 100);
  const brightness = clamp(req.body.brightness, -30, 30);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
  const outputName = `${id}.mp4`;
  const outputPath = path.join(OUTPUT, outputName);

  const filters = [];
  if (denoise > 0) {
    const d = (denoise / 100 * 3).toFixed(2);
    filters.push(`hqdn3d=${d}:${(denoise/100*2).toFixed(2)}:6:4.5`);
  }
  filters.push(`scale=-2:${heights[resolution]}:flags=lanczos`);
  if (sharpen > 0) {
    const amount = (sharpen / 100 * 1.2).toFixed(2);
    filters.push(`unsharp=5:5:${amount}:5:5:0`);
  }
  if (brightness !== 0) filters.push(`eq=brightness=${(brightness/100).toFixed(3)}`);

  const args = [
    "-hide_banner", "-y", "-i", req.file.path,
    "-vf", filters.join(","),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19",
    "-c:a", "aac", "-b:a", "160k",
    "-movflags", "+faststart",
    "-progress", "pipe:1", "-nostats",
    outputPath
  ];

  jobs.set(id, { status:"processing", progress:0, output:null, error:null, created:Date.now() });
  res.json({ id });

  const child = spawn(ffmpeg, args);
  let duration = 0, buffer = "";
  const probe = spawn(ffmpeg, ["-i", req.file.path]);
  let probeText = "";
  probe.stderr.on("data", d => probeText += d.toString());
  probe.on("close", () => {
    const m = probeText.match(/Duration:\s*(\d{2}:\d{2}:\d{2}(?:\.\d+)?)/);
    if (m) duration = parseTime(m[1]);
  });

  child.stdout.on("data", chunk => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) {
      if (line.startsWith("out_time=") && duration > 0) {
        const seconds = parseTime(line.slice(9));
        const job = jobs.get(id);
        if (job) job.progress = Math.min(99, Math.round(seconds / duration * 100));
      }
    }
  });

  let errorText = "";
  child.stderr.on("data", chunk => errorText += chunk.toString());
  child.on("error", err => {
    jobs.set(id, { status:"error", progress:0, error:err.message, output:null, created:Date.now() });
    fs.unlink(req.file.path, () => {});
  });
  child.on("close", code => {
    fs.unlink(req.file.path, () => {});
    if (code === 0 && fs.existsSync(outputPath)) {
      const job = { status:"done", progress:100, output:`/outputs/${outputName}`, error:null, created:Date.now() };
      jobs.set(id, job);
      removeLater(outputPath);
    } else {
      const message = errorText.split(/\r?\n/).filter(Boolean).slice(-3).join(" ").slice(0,500);
      jobs.set(id, { status:"error", progress:0, output:null, error:message || "Pemrosesan video gagal.", created:Date.now() });
    }
  });
});
const photoStorage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, PHOTO_UPLOAD),
  filename: (_, file, cb) => {
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}.img`);
  }
});

const photoUpload = multer({
  storage: photoStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    cb(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype));
  }
});

app.post("/api/enhance-photo", photoUpload.single("photo"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Pilih foto terlebih dahulu." });
  }

  try {
    const scale = ["2", "4"].includes(req.body.scale)
      ? Number(req.body.scale) : 2;

    const sharpen = clamp(req.body.sharpen ?? 50, 0, 100);
    const denoise = req.body.denoise === "true";

    const metadata = await sharp(req.file.path).metadata();

    if (!metadata.width || !metadata.height) {
      throw new Error("Foto tidak valid.");
    }

    const outputName = `${Date.now()}-${Math.random()
      .toString(36).slice(2, 8)}.webp`;

    const outputPath = path.join(PHOTO_OUTPUT, outputName);

    let image = sharp(req.file.path).rotate();

    if (denoise) image = image.median(3);

    image = image.resize({
      width: metadata.width * scale,
      height: metadata.height * scale,
      fit: "fill",
      kernel: "lanczos3"
    });

    if (sharpen > 0) {
      image = image.sharpen(sharpen / 100 * 2);
    }

    await image
      .webp({ quality: 95, effort: 6 })
      .toFile(outputPath);

    fs.unlink(req.file.path, () => {});
    removeLater(outputPath);

    res.json({
      status: "done",
      output: `/photo-outputs/${outputName}`
    });

  } catch (error) {
    fs.unlink(req.file.path, () => {});
    res.status(500).json({
      error: error.message || "Gagal memproses foto."
    });
  }
});
app.get("/api/status/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error:"Pekerjaan tidak ditemukan atau sudah kedaluwarsa." });
  res.json({ status:job.status, progress:job.progress, output:job.output, error:job.error });
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE")
    return res.status(413).json({ error:"Ukuran video maksimal 200 MB." });
  res.status(400).json({ error:err.message || "Permintaan tidak valid." });
});

app.listen(PORT, () => console.log(`Klepon Enhance aktif di port ${PORT}`));
