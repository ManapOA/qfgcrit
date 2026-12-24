import { useRef, useState } from "react";
const partners = [
  ["anyz", "ANYZ", "anyz_kz"],
  ["wheelon", "WHEELON", "wheelon.jey"],
  ["velolegend", "VeloLegend", "velolegend_masters"],
  ["velokor", "Велокор", "velocoremag"],
  ["ursula", "Ursula", "ursula_bags"],
  ["stitch", "Stitch", "stitch_view"],
  ["qfg", "QFG", "qazaqstan_fixed_gear"],
  ["onlyfix", "ONLYFIX", "onlyfix"],
  ["musterskaya", "Musterskaya", "muster.track01"],
  ["menisk", "MENISK", "menisk.design"],
  ["kustbarash", "Кустбараш", "kustbarash"],
  ["hhx", "HHX", "hhxbrand"],
  ["gosha", "Gosha Orekhov", "goshaorekhovbags"],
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
      <small>04 / ПАРТНЁРЫ ГОНКИ</small>
      <div className="partnersHead">
        <h2>СПОНСОРЫ</h2>
        <div>
          <button aria-label="Листать назад" onClick={() => scroll(-1)}>
            ←
          </button>
          <button aria-label="Листать вперёд" onClick={() => scroll(1)}>
            →
          </button>
        </div>
      </div>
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
