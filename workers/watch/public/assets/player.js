// Quality switching. Without this script the 1080p source simply plays.
const video = document.querySelector('video');
const group = document.querySelector('.quality');
const error = document.querySelector('.error');

if (video && group && error) {
  const buttons = [...group.querySelectorAll('button')];
  group.hidden = false;
  // Where to resume once the new file knows its length.
  let resumeAt = null;

  video.addEventListener('loadedmetadata', () => {
    if (resumeAt !== null) video.currentTime = resumeAt;
    resumeAt = null;
  });
  video.addEventListener('loadeddata', () => (error.hidden = true));
  // Capture: a failing <source> reports on itself, not on the video.
  video.addEventListener('error', () => (error.hidden = false), true);

  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      const playing = !video.paused;
      resumeAt ??= video.currentTime;
      for (const other of buttons) {
        other.setAttribute('aria-pressed', String(other === button));
      }
      video.src = button.dataset.src;
      video.load();
      // Called within the click, or iOS refuses it.
      if (playing) video.play().catch(() => {});
    });
  }
}
