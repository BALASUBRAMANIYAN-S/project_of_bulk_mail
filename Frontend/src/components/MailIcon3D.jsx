// The 📨 BulkMail icon, drawn with CSS so it can move in 3D.
// mode: "idle" (floats gently), "intro" (flies in and opens), "sending" (rushes forward again and again),
//       "sent" (flies away), "static" (no motion)
// tile: sits on a blue app-icon tile (size is then the tile's size)
export default function MailIcon3D({ size = 120, mode = 'idle', tile = false, className = '', label }) {
  const a11y = { role: label ? 'img' : undefined, 'aria-label': label, 'aria-hidden': label ? undefined : true };
  const envelope = (
    <span className={`env3d env3d--${mode} ${tile ? '' : className}`} style={{ '--s': `${tile ? Math.round(size * 0.8) : size}px` }} {...(tile ? {} : a11y)}>
      <span className="env3d-lines">
        <i />
        <i />
        <i />
      </span>
      <span className="env3d-tilt">
        <span className="env3d-body">
          <span className="env3d-back" />
          <span className="env3d-letter">
            <i />
            <i />
            <i />
          </span>
          <span className="env3d-fold env3d-fold--left" />
          <span className="env3d-fold env3d-fold--right" />
          <span className="env3d-fold env3d-fold--bottom" />
          <span className="env3d-flap" />
          <span className="env3d-shine" />
        </span>
      </span>
      {!tile && <span className="env3d-shadow" />}
    </span>
  );
  if (!tile) return envelope;
  return (
    <span className={`env3d-app env3d-app--${mode} ${className}`} style={{ '--t': `${size}px` }} {...a11y}>
      {envelope}
    </span>
  );
}
