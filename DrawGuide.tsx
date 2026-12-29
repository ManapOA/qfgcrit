import { freeSlots, prizeSlots, prizeSummary, joinLabel } from "./drawRules";
const steps = [
  {
    title: "Подай заявку",
    caption:
      "После открытия приёма нажми «" +
      joinLabel +
      "» в боте. Это сразу подаст заявку.",
    art: (
      <g transform="rotate(-8 160 84)">
        <rect
          x="90"
          y="20"
          width="140"
          height="146"
          rx="16"
          fill="#111"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          d="M144 31h32"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="160" cy="72" r="30" fill="var(--red)" />
        <path
          d="M138 70l43-17-8 38-16-12 15-17-20 14-4 1z"
          fill="currentColor"
        />
        <rect
          x="101"
          y="112"
          width="118"
          height="30"
          rx="5"
          fill="currentColor"
        />
        <text x="160" y="124" fill="#111" fontSize="11">
          Участвовать
          <tspan x="160" dy="12" fontSize="9">
            Женская категория
          </tspan>
        </text>
        <path
          d="M198 155l-9-27 26 13-11 3 8 12-6 4-8-12z"
          fill="var(--red)"
          stroke="#111"
          strokeWidth="2"
        />
      </g>
    ),
  },
  {
    title: "Узнай своё место",
    caption:
      "После закрытия нажми «Мой статус» в боте. Если место освободится, очередь сдвинется.",
    art: (
      <g transform="rotate(-6 160 90)">
        {["Бесплатно", "Скидка 50%", "Резерв"].map((label, i) => (
          <g
            key={label}
            transform={"translate(" + (47 + i * 10) + " " + (22 + i * 46) + ")"}
            fill={i === 1 ? "#111" : "currentColor"}
          >
            <path
              fill={["var(--red)", "var(--ink)", "#383437"][i]}
              d="M0 0h206v14a6 6 0 0 0 0 12v14H0V26a6 6 0 0 0 0-12Z"
            />
            <path
              d="M76 0v40"
              stroke={i === 1 ? "#111" : "currentColor"}
              strokeDasharray="3 3"
            />
            <text x="39" y="26" fontSize="17">
              {
                [
                  "1–" + freeSlots,
                  freeSlots + 1 + "–" + prizeSlots,
                  prizeSlots + 1 + "+",
                ][i]
              }
            </text>
            <text x="140" y="26" fontSize="16">
              {label}
            </text>
          </g>
        ))}
      </g>
    ),
  },
  {
    title: "Подтверди участие",
    caption:
      "Получила место? Нажми «Я приду» в течение 15 минут. При отказе или опоздании место перейдёт следующей участнице.",
    art: (
      <g>
        <path
          d="M160 20v16m-12-17h24m34 33 11-13"
          stroke="currentColor"
          strokeWidth="9"
        />
        <circle
          cx="160"
          cy="93"
          r="60"
          fill="#111"
          stroke="currentColor"
          strokeWidth="5"
        />
        <circle
          cx="160"
          cy="93"
          r="50"
          fill="none"
          stroke="#807777"
          strokeDasharray="2 11.09"
          strokeWidth="6"
        />
        <path
          d="M160 43a50 50 0 0 1 50 50"
          stroke="var(--red)"
          strokeWidth="8"
          fill="none"
        />
        <text x="160" y="101" fontSize="29">
          15:00
        </text>
        <rect x="93" y="125" width="134" height="36" rx="5" fill="var(--red)" />
        <path
          d="m111 143 5 5 10-11"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        />
        <text x="171" y="149" fontSize="17">
          Я приду
        </text>
      </g>
    ),
  },
];
export function DrawGuide() {
  return (
    <>
      <h2>Как это работает</h2>
      <ol className="steps">
        {steps.map(({ title, caption, art }, i) => (
          <li key={title}>
            <svg
              viewBox="0 0 320 180"
              role="img"
              aria-label={
                [
                  "Кнопка «" + joinLabel + "» в Telegram",
                  prizeSummary,
                  "15 минут на ответ «Я приду»",
                ][i]
              }
              fill="currentColor"
              textAnchor="middle"
            >
              <path
                d="M0 134 320 46M0 141 320 53M0 148 320 60"
                stroke="#e31e32"
                opacity=".45"
              />
              {art}
            </svg>
            <h3>
              <span>0{i + 1}</span>
              {title}
            </h3>
            <p>{caption}</p>
          </li>
        ))}
      </ol>
      <p>
        После закрытия на сайте появятся время заявки и полный логин Telegram.
      </p>
      <details>
        <summary>Как формируется очередь</summary>
        <p>
          Организаторы не участвуют в розыгрыше. Один аккаунт Telegram может
          подать одну заявку. Место зависит от того, в каком порядке сервер
          записал заявки. Запуск бота сам по себе места не даёт.
        </p>
        <p>
          С {prizeSlots + 1}-го места начинается резерв. Бот напишет, если до
          тебя дойдёт очередь. Если ты уже подтвердила участие со скидкой и
          получила бесплатный лот, повторно подтверждать участие не нужно.
        </p>
      </details>
    </>
  );
}
