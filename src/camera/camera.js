// camera.js — getUserMedia + render video ke <canvas> (layer bawah)
export async function startCamera(canvas, { facingMode = 'user', idealW = 1280, idealH = 720, onFrame = null } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: idealW }, height: { ideal: idealH } },
    audio: false,
  });
  const video = document.createElement('video');
  video.srcObject = stream;
  video.playsInline = true;
  video.muted = true;
  await video.play();

  // tunggu metadata supaya dimensi valid
  if (!video.videoWidth) {
    await new Promise((res) => video.addEventListener('loadedmetadata', res, { once: true }));
  }

  const ctx = canvas.getContext('2d');
  let rafId = 0;

  function draw() {
    // mirror (front camera feel)
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    // cover-fit video ke canvas
    const vw = video.videoWidth || canvas.width;
    const vh = video.videoHeight || canvas.height;
    const scale = Math.max(canvas.width / vw, canvas.height / vh);
    const w = vw * scale, h = vh * scale;
    ctx.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    ctx.restore();
    rafId = requestAnimationFrame(draw);
    if (onFrame) onFrame(ctx, canvas);
  }
  draw();

  return {
    stop() {
      cancelAnimationFrame(rafId);
      for (const t of stream.getTracks()) t.stop();
    },
    video,
    stream,
  };
}
