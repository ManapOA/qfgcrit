import { useRef, useState } from "react";
const partners = [
  ["gearzone", "GearZone", "gearzone.kz"],
  ["anyz", "ANYZ", "anyz_kz"],
  ["qfg", "QFG", "qazaqstan_fixed_gear"],
  ["kustbarash", "Кустбараш", "kustbarash"],
  ["onlyfix", "ONLYFIX", "onlyfix"],
  ["gosha", "Gosha Orekhov", "goshaorekhovbags"],
  ["menisk", "MENISK", "menisk.design"],
  ["musterskaya", "Musterskaya", "muster.track01"],
  ["velokor", "Велокор", "velocoremag"],
  ["velolegend", "VeloLegend", "velolegend_masters"],
  ["wheelon", "WHEELON", "wheelon.jey"],
  ["stitch", "Stitch", "stitch_view"],
  ["hhx", "HHX", "hhxbrand"],
  ["ursula", "Ursula", "ursula_bags"],
];
function profile(handle: string) {
  return (
    <a
      href={"https://www.instagram.com/" + handle + "/"}
      rel="noopener noreferrer"
      target="_blank"
    >
      @{handle} ↗
    </a>
  );
}
export function Sponsors() {
  const strip = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, view] = useState(0);
  const [image, name, handle] = partners[current];
  function move(step: number) {
    view((i) => (i + step + partners.length) % partners.length);
  }
  function scroll(step: number) {
    const el = strip.current;
    if (el)
      el.scrollBy({
        left: step * ((el.firstElementChild?.clientWidth || 0) + 16),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  return (
    <section className="wide" id="sponsors">
      <div className="partnersHead">
        <h2>Спонсоры</h2>
        <div>
          <button aria-label="Листать назад" onClick={() => scroll(-1)}>
            ←
          </button>
          <button aria-label="Листать вперёд" onClick={() => scroll(1)}>
            →
          </button>
        </div>
      </div>
      <a
        className="sponsorWall"
        href="/poster.webp"
        target="_blank"
        rel="noreferrer"
        aria-label="Открыть афишу со всеми спонсорами"
      >
        <img
          src="/poster.webp"
          alt="GearZone, ANYZ, QFG, Кустбараш, Onlyfix, Gosha Orekhov, Menisk, Musterskaya, Велокор, VeloLegend, Wheelon, Cadence Shop, Stitch, HHX, Ursula"
        />
      </a>
      <div className="strip" ref={strip}>
        {partners.map(([slug, title, user], i) => (
          <div key={slug}>
            <button
              className="posterCard"
              aria-label={"Увеличить карточку " + title}
              onClick={() => {
                view(i);
                dialog.current?.showModal();
              }}
            >
              <img
                loading="lazy"
                width="1080"
                height="1350"
                src={"/sponsors/" + slug + ".webp"}
                alt={title}
              />
            </button>
            {profile(user)}
          </div>
        ))}
      </div>
      <dialog
        aria-label="Карточка спонсора"
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(-1);
          if (e.key === "ArrowRight") move(1);
        }}
      >
        <div className="lightbox">
          <div>
            <small>
              {current + 1} / {partners.length}
            </small>
            <button
              aria-label="Закрыть"
              onClick={() => dialog.current?.close()}
            >
              ✕
            </button>
          </div>
          <img src={"/sponsors/" + image + ".webp"} alt={name} />
          <div>
            <button aria-label="Назад" onClick={() => move(-1)}>
              ←
            </button>
            {profile(handle)}
            <button aria-label="Вперёд" onClick={() => move(1)}>
              →
            </button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
