import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { GameEngine } from "../game/engine";
import { makeUnits } from "../game/units3d";
import { bosses, siegeThreat } from "../game/bosses";

export default function BossGallery({
  onChallenge,
}: {
  onChallenge: (type: (typeof bosses)[number]["type"]) => void;
}) {
  const [index, select] = useState(0);
  const [pose, setPose] = useState("Walk");
  const preview = useRef({ pose: "Walk", start: 0 });
  const active = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const turn = useRef(-0.56);
  const drag = useRef<number | null>(null);
  const [flat, setFlat] = useState(false);
  const info = bosses[index];
  const waves = GameEngine.previewBoss;
  const [states] = useState(() => bosses.map(b => waves(b.type)));
  const stats = states[index];
  const unit = stats.enemies[0];
  useEffect(() => {
    const surface = canvas.current!;
    const context = surface.getContext("webgl2", {
      alpha: true,
      antialias: true,
    });
    if (!context) {
      setFlat(true);
      return;
    }
    const renderer = new T.WebGLRenderer({
      canvas: surface,
      context,
      alpha: true,
      antialias: true,
    });
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 40);
    const units = makeUnits(true);
    const key = new T.DirectionalLight(0xffefd6, 2.5),
      rim = new T.DirectionalLight(0x9edbff, 3);
    key.position.set(-3, 5, 4);
    rim.position.set(1, 3, -3);
    const base = new T.Mesh(
      new T.CylinderGeometry(1.33, 1.42, 0.16, 48),
      new T.MeshStandardMaterial({ color: 0x233443 })
    );
    base.position.y = -0.09;
    const band = new T.Mesh(
      new T.TorusGeometry(1.29, 0.026, 6, 64),
      new T.MeshBasicMaterial()
    );
    band.rotation.x = Math.PI / 2;
    const shadow = new T.Mesh(
      new T.CircleGeometry(0.86, 48),
      new T.MeshBasicMaterial({
        color: 0x060517,
        transparent: true,
        opacity: 0.36,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    shadow.scale.y = 0.76;
    scene.add(shadow);
    scene.add(
      units.group,
      base,
      band,
      key,
      rim,
      new T.HemisphereLight(0xfffafa, 0x99aabb, 1.55)
    );
    const resize = () => {
      const w = surface.clientWidth,
        h = surface.clientHeight;
      if (w * h === 0) return;
      renderer.setSize(w * 1.6, h * 1.6, false);
      camera.right = Math.max(1.8, (1.64 * w) / h);
      camera.left = -camera.right;
      camera.top = (camera.right * h) / w;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    resize();
    let frame = 0,
      prev = performance.now(),
      time = 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function step(now: number) {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!reduced) time += dt;
      const i = active.current,
        state = states[i];
      const boss = state.enemies[0];
      boss.walkCycle = time * 0.82;
      {
        const mode = preview.current.pose;
        const age = (now - preview.current.start) / 1000;
        boss.bossTime =
          mode === "Attack"
            ? (age % 2.4) * 1000
            : mode === "Rage"
              ? (boss.type === "bossQuadrupedLion" ? 6800 : 4400) +
                (age % 1) * 300
              : 2000;

        boss.hp = mode === "Rage" ? boss.maxHp * 0.24 : boss.maxHp;
        boss.molted = mode === "Rage";
        boss.dying = mode === "Death" && age % 2 < 1.45;
        boss.dyingTimer = boss.dying ? Math.max(0, 300 - (age % 2) * 235) : 0;
      }
      units.update(state, time);
      units.group.rotation.y = turn.current + Math.sin(time * 0.52) * 0.18;
      band.material.color.set(bosses[i].accent);
      const y = boss.isFlying
        ? 1.14
        : boss.type === "bossTitan"
          ? 1.13
          : boss.type === "splitterBoss"
            ? 1.02
            : 0.86;
      camera.position.set(0, y + 2.45, 7);
      camera.lookAt(0, y, 0);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      units.dispose();
      for (const m of [base, band, shadow]) {
        m.material.dispose();
        m.geometry.dispose();
      }
      renderer.dispose();
    };
  }, [states]);
  const crop = (i: number) => ({
    backgroundImage: "url(/art/bosses.png)",
    backgroundSize: "500% 200%",
    backgroundPosition: (i % 5) * 25 + "% " + (i < 5 ? 0 : 100) + "%",
  });
  return (
    <section
      className="bossbook"
      style={{
        width: "min(830px,96%)",
        color: "#f7ebd5",
        background: "#081622f5",
        border: "1px solid #65573d",
        borderRadius: 16,
        padding: 14,
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(10,1fr)",
          gap: 5,
        }}
        className="bossfaces"
      >
        {bosses.map((b, i) => (
          <button
            key={b.type}
            aria-label={b.name}
            aria-pressed={i === index}
            title={b.title}
            onClick={() => {
              preview.current = { pose: "Walk", start: performance.now() };
              setPose("Walk");
              select(i);
              active.current = i;
              turn.current = -0.56;
            }}
            style={{
              ...crop(i),
              aspectRatio: "1",
              cursor: "pointer",
              borderRadius: 8,
              border: "2px solid " + (i === index ? b.accent : "#293643"),
              opacity: i === index ? 1 : 0.75,
              boxShadow: i === index ? "0 0 14px " + b.accent + "66" : "none",
            }}
          />
        ))}
      </div>
      <div
        className="bossbody"
        style={{
          display: "grid",
          gridTemplateColumns: "1.1fr 1fr",
          gap: 16,
          alignItems: "center",
          marginTop: 12,
        }}
      >
        <div
          style={{
            background:
              "radial-gradient(ellipse at center," +
              info.accent +
              "39,transparent 70%)",
            textAlign: "center",
          }}
        >
          {flat ? (
            <div
              style={{
                ...crop(index),
                width: 190,
                aspectRatio: 1,
                margin: "auto",
              }}
            />
          ) : (
            <canvas
              ref={canvas}
              style={{
                width: "100%",
                height: "clamp(195px,35vh,335px)",
                touchAction: "none",
                cursor: "grab",
              }}
              aria-label={info.title + " 3D model"}
              onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = e.clientX;
              }}
              onPointerMove={e => {
                if (drag.current !== null) {
                  turn.current += (e.clientX - drag.current) * 0.016;
                  drag.current = e.clientX;
                }
              }}
              onLostPointerCapture={() => (drag.current = null)}
            />
          )}
          {!flat && (
            <div
              role="group"
              aria-label={info.name + " animation"}
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 6,
                marginBottom: 6,
              }}
            >
              {["Walk", "Attack", "Rage", "Death"].map(value => (
                <button
                  key={String(value)}
                  aria-pressed={pose === value}
                  style={{
                    background: pose === value ? "#823622" : "#10202c",
                    border:
                      "1px solid " + (pose === value ? "#ffb078" : "#405365"),
                    color: "#fff1d7",
                    borderRadius: 6,
                    padding: "5px 8px",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    preview.current = { pose: value, start: performance.now() };
                    setPose(value);
                  }}
                >
                  {value === "Walk" && unit.isFlying
                    ? "Fly"
                    : value === "Walk" && unit.type === "bossSerpent"
                      ? "Slither"
                      : value}
                </button>
              ))}
            </div>
          )}
          {!flat && (
            <button
              style={{ color: "#a8c1ca", fontSize: 12, cursor: "pointer" }}
              onClick={() => (turn.current += Math.PI / 2)}
            >
              ↻ Rotate or drag the model
            </button>
          )}
        </div>
        <article style={{ padding: "6px 12px", fontFamily: "Bitter,serif" }}>
          <div
            style={{
              font: "bold 11px sans-serif",
              letterSpacing: 2,
              color: info.accent,
            }}
          >
            WAVE {stats.stats.wave} · {info.title.toUpperCase()}
          </div>
          <h2 style={{ fontSize: 32, margin: "4px 0" }}>{info.name}</h2>
          <div style={{ font: "13px sans-serif", color: "#bccee0" }}>
            {unit.maxHp.toLocaleString()} HP · {unit.damage} lives ·{" "}
            {unit.reward} gold
          </div>
          <h3 style={{ color: info.accent, fontSize: 19, marginTop: 16 }}>
            {info.skill}
          </h3>
          <p>{info.effect}</p>
          <p
            style={{
              marginTop: 12,
              borderLeft: "2px solid " + info.accent,
              paddingLeft: 10,
              color: "#b5dcca",
            }}
          >
            {info.counter}
            <br />
            {siegeThreat(info.type).warning}. Counter with{" "}
            {siegeThreat(info.type).counter}.
          </p>
          <button
            style={{
              background: info.accent,
              color: "#101720",
              borderRadius: 7,
              padding: "9px 17px",
              marginTop: 15,
              fontWeight: "bold",
              cursor: "pointer",
            }}
            onClick={() => onChallenge(info.type)}
          >
            Challenge {info.name}
          </button>
          <div
            style={{ font: "12px sans-serif", color: "#b4c7d8", marginTop: 7 }}
          >
            1 life · {500 + 115 * stats.stats.wave} gold · 30s to build
          </div>
        </article>
      </div>
      <style>
        {
          "@media(max-width:610px){.bossbook .bossfaces{grid-template-columns:repeat(5,1fr)!important}.bossbook .bossbody{grid-template-columns:1fr!important}}"
        }
      </style>
    </section>
  );
}
