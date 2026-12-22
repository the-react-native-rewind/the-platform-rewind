"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { signup } from "@/game/api";
import { addShard, updateGame, useGame, useReducedMotion } from "@/game/store";
import { TelescopeMoon } from "@/game/TelescopeMoon";
import type { InteractableId } from "@/game/room";
import { partnerCabinets } from "@/data/partnerCabinets";

export const SHARDS = [
  { n: 1, name: "Signal", where: "Link with the Mothership at the quantum rig." },
  { n: 2, name: "Tape", where: "Play a tape on the VCR." },
  { n: 3, name: "Agent", where: "Answer The Agentic Rewind machine." },
  { n: 4, name: "Bridge", where: "Answer The React Native Rewind machine." },
  { n: 5, name: "Star", where: "Find the coordinates and use the telescope." },
  { n: 6, name: "Liaison", where: "Never sent by wire. Franz or Luke hand it over in person." },
] as const;

function Frame({ title, tone, onClose, children, wide }: { title: string; tone: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="panel-backdrop" onClick={onClose}>
      <section
        className={`panel panel-${tone}${wide ? " panel-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="panel-head">
          <h2>{title}</h2>
          <button type="button" className="panel-close" onClick={onClose} autoFocus>
            Close <kbd>Esc</kbd>
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- small dialogs

const dialogs: Partial<Record<InteractableId, { title: string; lines: string[] }>> = {
  seam: {
    title: "The unfinished wall",
    lines: [
      "Your hand goes through it. Behind the concrete there is only grid, the same green lines that hold up the room above.",
      "Somebody stopped rendering here. Whoever it was left in a hurry, or ran out of budget.",
    ],
  },
  hole: {
    title: "A hole in the floor",
    lines: [
      "Colours you have no name for turn slowly down there, one ring after another. Sparks come up and go out before they reach your hands.",
      "Whatever is under here has not been rendered yet. It looks like it is waiting for something.",
    ],
  },
  vent: {
    title: "A ventilation panel",
    lines: [
      "A metal grille high on the wall, held on by four screws. Too high to reach from the floor.",
      "Something solid to stand on, right underneath it, would help.",
    ],
  },
  window: {
    title: "The window",
    lines: [
      "One flat, deep blue, and not a cloud in it. None of this sky is real.",
      "Now and then it hiccups, and the picture tears for a second. The ship behind the Moon never does. It just watches.",
    ],
  },
  cat: {
    title: "Pixel",
    lines: ["Pixel opens one green eye and purrs at a frequency your phone cannot record.", "The tag on the collar reads 7."],
  },
  plant: {
    title: "The plant",
    lines: ["An Earth plant. Every leaf leans toward the window, as if it knows where the ship is parked.", "Someone painted a 2 on the pot."],
  },
};

/** What you see of Pixel when he has run into the scene behind an exit. */
export const CAT_IN_PORTAL = "Two green eyes blink up at you from between the turning rings. Pixel is down there, quite calm, washing a paw. He will come back up when he is ready.";
export const CAT_IN_DUCT = "Pixel is already in here, a little way ahead. He looks back at you over his shoulder, tail up, and waits.";

export function DialogPanel({ id, onClose, catPlace = "room" }: { id: InteractableId; onClose: () => void; catPlace?: string }) {
  const dialog = dialogs[id];
  if (!dialog) return null;
  return (
    <Frame title={dialog.title} tone="room" onClose={onClose}>
      {dialog.lines.map((line) => (
        <p key={line} className="panel-text">
          {line}
        </p>
      ))}
      {id === "hole" && catPlace === "portal" && <p className="panel-text panel-cat">{CAT_IN_PORTAL}</p>}
    </Frame>
  );
}

// ---------------------------------------------------------------- out through the vent

/** A short pixel scene: the duct, seen from inside, and the cadet's back crawling away down it. */
function DuctScene({ cat = false }: { cat?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    g.fillStyle = "#05070d";
    g.fillRect(0, 0, 96, 40);
    // Square rings of duct, getting smaller and darker towards the far end.
    for (let i = 0; i < 6; i++) {
      const inset = i * 6;
      g.fillStyle = i % 2 ? "#0e1626" : "#141e33";
      g.fillRect(inset, inset * 0.45, 96 - inset * 2, 40 - inset * 0.9);
    }
    g.fillStyle = "#05070d";
    g.fillRect(30, 12, 36, 16);
    g.fillStyle = "#1a2a44";
    g.fillRect(44, 18, 8, 4);
    // The cadet from behind: hood, head, hoodie, boots.
    g.fillStyle = "#3a2a22";
    g.fillRect(41, 24, 14, 5);
    g.fillStyle = "#e8743b";
    g.fillRect(39, 28, 18, 9);
    g.fillStyle = "#b9561f";
    g.fillRect(39, 34, 18, 3);
    g.fillStyle = "#1b1428";
    g.fillRect(41, 37, 5, 3);
    g.fillRect(50, 37, 5, 3);
    if (cat) {
      // Pixel, further down the duct, looking back: a small gray cat with green eyes.
      g.fillStyle = "#8b90a0";
      g.fillRect(52, 15, 9, 5);
      g.fillRect(58, 12, 5, 5);
      g.fillRect(58, 11, 1, 1);
      g.fillRect(62, 11, 1, 1);
      g.fillRect(50, 12, 1, 4);
      g.fillStyle = "#5dff8a";
      g.fillRect(59, 14, 1, 1);
      g.fillRect(61, 14, 1, 1);
    }
  }, [cat]);
  return <canvas ref={ref} width={96} height={40} className="duct-scene" role="img" aria-label={cat ? "The cadet crawling down a narrow metal duct, with Pixel the cat a little way ahead" : "The cadet crawling away down a narrow metal duct"} />;
}

export function VentExitPanel({ onClose, catInDuct = false }: { onClose: () => void; catInDuct?: boolean }) {
  return (
    <Frame title="Out through the vent" tone="room" onClose={onClose}>
      <DuctScene cat={catInDuct} />
      {catInDuct && <p className="panel-text panel-cat">{CAT_IN_DUCT}</p>}
      <p className="panel-text">The grille comes off after two turns of each screw. Behind it is a narrow duct, just wide enough for you and a hoodie.</p>
      <p className="panel-text">You crawl through it on your elbows and come out the other side, out of the room. There is nothing out here yet. The way back is the way you came.</p>
      <button type="button" className="quick-submit" onClick={onClose} autoFocus>
        Crawl back into the room
      </button>
    </Frame>
  );
}

// ---------------------------------------------------------------- the two machines

const machines = {
  tar: {
    title: "The Agentic Rewind",
    tone: "tar",
    list: "agentic",
    href: "https://theagenticrewind.com",
    site: "theagenticrewind.com",
    lore: [
      "We test the AI hype so you only get what actually ships.",
      "The cabinet hums. A small face on the screen studies you, then asks its one question.",
    ],
    shard: 3,
    question: "An agent wakes up in a terminal with a model and a loop. What does it still need before it can do real work?",
    options: ["A mascot", "More hype", "A goal and tools"],
    answer: 2,
    win: "The face smiles. A lime shard drops into the coin tray.",
  },
  trnr: {
    title: "The React Native Rewind",
    tone: "trnr",
    list: "react-native",
    href: "https://thereactnativerewind.com",
    site: "thereactnativerewind.com",
    lore: [
      "The weekly React Native newsletter that doesn't suck.",
      "The atom on the screen spins faster as you lean in. A question scrolls up.",
    ],
    shard: 4,
    question: "The old bridge between JavaScript and native is gone. What do the new-architecture tribes use instead?",
    options: ["A ferry", "JSI", "XML"],
    answer: 1,
    win: "The atom locks into place. A cream shard slides out of the coin door.",
  },
} as const;

function MiniSignup({ list, name }: { list: string; name: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "done" | "error"; text: string }>({ kind: "idle", text: "" });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState({ kind: "sending", text: "" });
    const result = await signup(email, [list], "", "cabinet");
    if (!result.ok) {
      setState({ kind: "error", text: result.error });
      return;
    }
    updateGame((game) => ({
      ...game,
      access: game.access ?? result.access,
      lists: Array.from(new Set([...game.lists, ...result.lists])),
      source: game.source ?? "site",
      signedUp: true,
    }));
    setState({ kind: "done", text: result.lines.join(" ") });
  }

  if (state.kind === "done") return <p className="panel-text">{state.text}</p>;
  return (
    <form className="mini-signup" onSubmit={submit}>
      <label>
        <span>Tune in to {name}</span>
        <input type="email" required autoComplete="email" placeholder="you@earth.dev" value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <button type="submit" disabled={state.kind === "sending"}>
        {state.kind === "sending" ? "Sending" : "Subscribe"}
      </button>
      {state.kind === "error" && <p className="panel-error">{state.text}</p>}
    </form>
  );
}

export function MachinePanel({ id, onClose, onShard }: { id: "tar" | "trnr"; onClose: () => void; onShard: (n: number) => void }) {
  const machine = machines[id];
  const game = useGame();
  const [wrong, setWrong] = useState<number | null>(null);
  const solved = game.shards.includes(machine.shard);

  const answer = (index: number) => {
    if (index === machine.answer) {
      setWrong(null);
      addShard(machine.shard);
      onShard(machine.shard);
    } else {
      setWrong(index);
    }
  };

  return (
    <Frame title={machine.title} tone={machine.tone} onClose={onClose} wide>
      <div className="machine">
        <div className="machine-lore">
          {machine.lore.map((line) => (
            <p key={line} className="panel-text">
              {line}
            </p>
          ))}
          <a className="machine-link" href={machine.href} target="_blank" rel="noreferrer">
            Read it at {machine.site}
          </a>
          {game.lists.includes(machine.list) ? (
            <p className="panel-fine">You are tuned in to this signal.</p>
          ) : (
            <MiniSignup list={machine.list} name={machine.title} />
          )}
        </div>
        <div className="machine-quiz">
          <h3>{solved ? "Shard received" : "The question"}</h3>
          {solved ? (
            <p className="panel-text">{machine.win}</p>
          ) : (
            <>
              <p className="panel-text">{machine.question}</p>
              <div className="quiz-options">
                {machine.options.map((option, index) => (
                  <button type="button" key={option} className={wrong === index ? "is-wrong" : ""} onClick={() => answer(index)}>
                    {option}
                  </button>
                ))}
              </div>
              {wrong !== null && <p className="panel-error">The cabinet buzzes. Not that one.</p>}
            </>
          )}
        </div>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------- telescope

const DIALS = [
  { key: "cat", label: "Collar" },
  { key: "plant", label: "Pot" },
  { key: "board", label: "Board" },
] as const;

export function TelescopePanel({ onClose, onShard }: { onClose: () => void; onShard: (n: number) => void }) {
  const game = useGame();
  const still = useReducedMotion();
  const [digits, setDigits] = useState([0, 0, 0]);
  const [miss, setMiss] = useState(false);
  const solved = game.shards.includes(5);

  const turn = (i: number, by: number) => {
    setMiss(false);
    setDigits((current) => current.map((value, j) => (j === i ? (value + by + 10) % 10 : value)));
  };

  const focus = (event: FormEvent) => {
    event.preventDefault();
    if (digits.join("") === "724") {
      addShard(5);
      onShard(5);
    } else {
      setMiss(true);
    }
  };

  return (
    <Frame title="The telescope" tone="room" onClose={onClose}>
      {solved ? (
        <>
          <p className="panel-text">The lens finds the Moon. Something just behind it blinks green, three times. Shard 5 is yours.</p>
          <TelescopeMoon still={still} />
        </>
      ) : (
        <form onSubmit={focus}>
          <p className="panel-text">Three brass dials. Someone scratched a word under each one.</p>
          <div className="dials">
            {DIALS.map((dial, i) => (
              <div key={dial.key} className="dial">
                <button type="button" onClick={() => turn(i, 1)} aria-label={`${dial.label} up`}>
                  +
                </button>
                <output aria-label={dial.label}>{digits[i]}</output>
                <button type="button" onClick={() => turn(i, -1)} aria-label={`${dial.label} down`}>
                  −
                </button>
                <span>{dial.label}</span>
              </div>
            ))}
          </div>
          <button type="submit" className="panel-action">
            Focus
          </button>
          {miss && <p className="panel-error">Only stars. Those are not the coordinates.</p>}
        </form>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------- the crate

export function CratePanel({ onClose }: { onClose: () => void }) {
  const game = useGame();
  return (
    <Frame title="The sealed crate" tone="room" onClose={onClose} wide>
      <p className="panel-text">
        Six sockets in the lid. A stencil on the side: THE BOX IS ON EARTH. You hold {game.shards.length} of 6 shards.
      </p>
      <ul className="shards">
        {SHARDS.map((shard) => {
          const held = game.shards.includes(shard.n);
          return (
            <li key={shard.n} className={held ? "is-held" : ""}>
              <span className="shard-gem" aria-hidden="true" />
              <span>
                <strong>
                  {shard.name}
                  {held ? " · held" : ""}
                </strong>
                <span>{shard.where}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {game.foundLog && <p className="panel-text crate-log">Under the six sockets sits a smaller one, scratched with a 0. It glows: you kept LOG 000.</p>}
      <p className="panel-fine">When all six are in, the crate asks where to send what is inside.</p>
    </Frame>
  );
}

// ---------------------------------------------------------------- partner cabinets

export function PartnerPanel({ id, onClose }: { id: "partner-a" | "partner-b"; onClose: () => void }) {
  const cab = partnerCabinets.find((entry) => entry.id === id);
  if (!cab) return null;
  return (
    <div className="panel-backdrop" onClick={onClose}>
      <section
        className="panel panel-partner"
        style={{ ["--partner" as string]: cab.colour }}
        role="dialog"
        aria-modal="true"
        aria-label={cab.placeholder ? "Open partner cabinet" : cab.name}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="panel-head">
          <h2>{cab.placeholder ? "Open partner slot" : cab.name}</h2>
          <button type="button" className="panel-close" onClick={onClose} autoFocus>
            Close <kbd>Esc</kbd>
          </button>
        </header>
        <div className="partner-marquee">
          {cab.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cab.logo} alt={cab.name} />
          ) : (
            <span>{cab.placeholder ? "Your logo here" : cab.name}</span>
          )}
        </div>
        <p className="panel-text">{cab.blurb}</p>
        <a className="panel-action partner-cta" href={cab.href} target={cab.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
          {cab.cta}
        </a>
        {cab.placeholder && <p className="panel-fine">Placeholder. The cabinet is waiting for a real partner.</p>}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- LOG 000

export const LOG_LINES = [
  "LOG 000. WRITTEN BEFORE THE ROOM WAS FINISHED.",
  "We built the room as a copy of a real one on Earth, so the Cadet would feel at home. We ran out of render before we reached the floor. If you are reading this, you walked under it.",
  "The Rewind Key was cut into six shards so no single signal could open the box. Five of them can be found up there. The sixth is carried by hand.",
  "One more thing. The box is not empty. It is addressed. That is all we may say on this line.",
];

export function LogPanel({ onClose, onFound }: { onClose: () => void; onFound: () => void }) {
  const game = useGame();
  const first = !game.foundLog;
  return (
    <Frame title="LOG 000" tone="log" onClose={onClose}>
      {LOG_LINES.map((line) => (
        <p key={line} className="panel-text">
          {line}
        </p>
      ))}
      {first ? (
        <button type="button" className="panel-action" onClick={onFound}>
          Keep the log
        </button>
      ) : (
        <p className="panel-fine">Kept. The Archivist does not know you have it. Probably.</p>
      )}
    </Frame>
  );
}
