const CUBE_FACES = ["front", "back", "right", "left", "top", "bottom"] as const;

function SceneCube({ variant }: { variant: "a" | "b" }) {
  return (
    <div className={`scene-cube cube-${variant}`}>
      {CUBE_FACES.map((face) => (
        <span key={face} className={`cube-face cube-face--${face}`} />
      ))}
    </div>
  );
}

export function SiteBackdrop() {
  return (
    <div className="site-scene" aria-hidden="true">
      <div className="scene-aurora scene-aurora-a" />
      <div className="scene-aurora scene-aurora-b" />
      <div className="scene-aurora scene-aurora-c" />
      <div className="scene-stars" />
      <div className="scene-orbits">
        <span className="orbit orbit-1" />
        <span className="orbit orbit-2" />
        <span className="orbit orbit-3" />
      </div>
      <div className="scene-floor-wrap">
        <div className="scene-floor" />
      </div>
      <div className="scene-horizon" />
      <SceneCube variant="a" />
      <SceneCube variant="b" />
      <div className="scene-vignette" />
    </div>
  );
}
