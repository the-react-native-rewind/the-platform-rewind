"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { redeemLink } from "@/game/api";
import { Corkboard } from "@/game/Corkboard";
import { skipsIntro, wantsIntroReplay } from "@/game/arrival";
import { nextPetSound, sound, type SoundName } from "@/game/sound";
import { SoundToggle } from "@/game/SoundToggle";
import { takeFragmentParam } from "@/game/link";
import { Engine } from "@/game/engine";
import { CratePanel, DialogPanel, LogPanel, MachinePanel, SHARDS, PartnerPanel, TelescopePanel, VentExitPanel } from "@/game/Panels";
import { BOARD_RECT, maps, type InteractableId, type MapId } from "@/game/room";
import { loadSprites } from "@/game/sprites";
import { addShard, readGame, updateGame, useGame, useReducedMotion } from "@/game/store";
import { QuickSignup } from "@/game/QuickSignup";
import { hudSignupLabel, hudSignupState } from "@/game/quickSignup";
import { TapeDeck } from "@/game/TapeDeck";
import { Terminal } from "@/game/Terminal";

type Phase = "boot" | "intro" | "zoom-in" | "terminal" | "board" | "zoom-out" | "room";
type Panel = "vcr" | "tar" | "trnr" | "telescope" | "box" | "cat" | "plant" | "hole" | "window" | "partner-a" | "partner-b" | "log" | "seam" | "vent" | "vent-exit";

const SOURCE_NAMES = { trnr: "The React Native Rewind", tar: "The Agentic Rewind" } as const;
const TRAVEL_MS = 520;

export function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const zoomFor = useRef<"terminal" | "board">("terminal");
  /** The last thing Pixel said, so the next pet sounds different. */
  const lastPet = useRef<SoundName | null>(null);
  /** The cadet is climbing onto the beanbag to open the vent. */
  const ventPending = useRef(false);
  const [phase, setPhase] = useState<Phase>("boot");
  const [zoomKind, setZoomKind] = useState<"terminal" | "board">("terminal");
  const [panel, setPanel] = useState<Panel | null>(null);
  /** The HUD's fast signup form. While it is open the room ignores the keyboard. */
  const [quick, setQuick] = useState(false);
  const openQuick = () => {
    engineRef.current?.releaseInput();
    setQuick(true);
  };
  const closeQuick = useCallback(() => setQuick(false), []);
  const [tape, setTape] = useState<string | null>(null);
  const [near, setNear] = useState<InteractableId | null>(null);
  /** Where Pixel was when a panel opened (he may be in the duct or down the hole). */
  const [catPlace, setCatPlace] = useState<"room" | "chamber" | "duct" | "portal">("room");
  const [seated, setSeated] = useState(false);
  const [mapId, setMapId] = useState<MapId>("room");
  const [hatchOpen, setHatchOpen] = useState(false);
  const [travel, setTravel] = useState(false);
  const [toast, setToast] = useState<{ kind: "shard"; n: number } | { kind: "log" } | { kind: "link"; text: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const game = useGame();
  const still = useReducedMotion();
  const linked = Boolean(game.access) || game.signedUp;
  // ?intro=1 or #intro: the signup intro again, as on a first visit, until the terminal is left once.
  const [replay, setReplay] = useState(false);

  const showShard = useCallback((shard: number) => {
    setToast({ kind: "shard", n: shard });
    window.setTimeout(() => setToast((current) => (current?.kind === "shard" && current.n === shard ? null : current)), 2800);
  }, []);

  const openTerminal = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMode("frozen");
    setPanel(null);
    zoomFor.current = "terminal";
    setZoomKind("terminal");
    setPhase("zoom-in");
    engine.zoomTo("in");
  }, []);

  const openBoard = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMode("frozen");
    setPanel(null);
    zoomFor.current = "board";
    setZoomKind("board");
    setPhase("zoom-in");
    engine.zoomTo("in", BOARD_RECT);
  }, []);

  const leaveTerminal = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    updateGame((state) => ({ ...state, seenIntro: true }));
    setReplay(false);
    engine.placeAtRig();
    setPhase("zoom-out");
    engine.zoomTo("out");
  }, []);

  const leaveBoard = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setPanel(null);
    setPhase("zoom-out");
    engine.zoomTo("out");
  }, []);

  /** Down the hatch or up the ladder, behind a short fade. */
  const goTo = useCallback(
    (id: MapId) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setMode("frozen");
      const swap = () => {
        engine.setMap(id);
        setMapId(id);
        engine.setMode("room");
      };
      if (still) {
        swap();
        return;
      }
      setTravel(true);
      window.setTimeout(swap, TRAVEL_MS / 2);
      window.setTimeout(() => setTravel(false), TRAVEL_MS);
    },
    [still],
  );

  /** On top of the beanbag: the cover comes off and the cadet crawls out. */
  const openVent = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    ventPending.current = false;
    engine.setMode("frozen");
    sound.play("vent");
    engine.ventOpen = true;
    updateGame((current) => ({ ...current, vent: true }));
    setCatPlace(engine.catPlace);
    setPanel("vent-exit");
  }, []);

  const openVentRef = useRef(openVent);
  useEffect(() => {
    openVentRef.current = openVent;
  }, [openVent]);

  const interact = useCallback(
    (id: InteractableId) => {
      const engine = engineRef.current;
      const voice: Partial<Record<InteractableId, SoundName>> = { tar: "machine", trnr: "machine", "partner-a": "machine", "partner-b": "machine", vcr: "machine", rig: "open", corkboard: "open", ladder: "step" };
      const say = voice[id];
      if (say) sound.play(say);
      if (id === "cat") {
        // A different sound each time: mostly purrs, now and then a meow or a chirp.
        const pet = nextPetSound(lastPet.current, Math.random);
        lastPet.current = pet;
        sound.play(pet);
        if (engine?.night) {
          // Petted in the dark: he goes wild, and bolts out of an open exit if there is one.
          window.setTimeout(() => sound.play("zoomies"), 420);
          engine.spookCat();
          return;
        }
      }
      if (id === "rig") {
        openTerminal();
        return;
      }
      if (id === "corkboard") {
        openBoard();
        return;
      }
      if (id === "hatch") {
        if (!engine) return;
        if (!engine.hatchOpen) {
          sound.play("hatch");
          engine.openHatch();
          setHatchOpen(true);
        } else {
          goTo("chamber");
        }
        return;
      }
      if (id === "beanbag") {
        sound.play("click");
        engine?.toggleSeat();
        return;
      }
      if (id === "vent") {
        if (!engine) return;
        if (engine.ventReady) {
          // The beanbag is under it: the cadet climbs up and stands on it, looking up, then opens the vent.
          if (ventPending.current) return;
          if (engine.perched) {
            openVent();
            return;
          }
          ventPending.current = true;
          sound.play("step");
          if (!engine.climbCouch()) ventPending.current = false;
          return;
        }
        engine.setMode("frozen");
        setPanel("vent");
        return;
      }
      if (id === "lamp") {
        engine?.toggleLamp();
        sound.play(engine?.lampOn ? "light-on" : "light-off");
        return;
      }
      if (id === "ladder") {
        goTo("room");
        return;
      }
      if (!say && id !== "cat") sound.play("open");
      engine?.setMode("frozen");
      if (engine) setCatPlace(engine.catPlace);
      setPanel(id);
    },
    [openTerminal, openBoard, goTo, openVent],
  );

  const closePanel = useCallback(() => {
    sound.play("close");
    setPanel(null);
    setTape(null);
    if (phase !== "board") engineRef.current?.setMode("room");
  }, [phase]);

  const keepLog = useCallback(() => {
    updateGame((state) => ({ ...state, foundLog: true }));
    setToast({ kind: "log" });
    window.setTimeout(() => setToast((current) => (current?.kind === "log" ? null : current)), 2800);
  }, []);

  const playFromBoard = useCallback((videoId: string) => {
    setTape(videoId);
    setPanel("vcr");
  }, []);

  const skipIntro = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.snapIn();
    setPhase("terminal");
  }, []);

  // Start the engine once, decide where the visit begins, and redeem a cross-site link.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    const engine = new Engine(canvas, {
      onNear: (id) => setNear(id),
      onInteract: (id) => interact(id),
      onIntroArrive: () => {
        window.setTimeout(() => {
          if (!alive) return;
          setPhase("zoom-in");
          engine.zoomTo("in");
        }, 380);
      },
      onSeat: (seated) => setSeated(seated),
      onFastPush: () => sound.play("push-fast"),
      onPerched: () => {
        // A beat standing on top, looking up at the grille, then it comes off.
        if (ventPending.current) window.setTimeout(() => openVentRef.current(), engine.reducedMotion ? 0 : 420);
      },
      onBeanbagPushed: (offset) => {
        // The first shove off the hole lets the portal's light out.
        if (readGame().beanbag === null) window.setTimeout(() => sound.play("portal"), 120);
        sound.play("push");
        updateGame((current) => ({ ...current, beanbag: offset }));
      },
      onStep: () => {
        if (!engineRef.current?.reducedMotion) sound.play("step", { pitch: 0.9 + Math.random() * 0.2 });
      },
      onZoomDone: (direction) => {
        if (direction === "in") {
          setPhase(zoomFor.current === "board" ? "board" : "terminal");
        } else {
          setPhase("room");
          engine.setMode("room");
        }
      },
    });
    engineRef.current = engine;
    // Dev and test hooks, never in a production build:
    // window.__tprMoonGlitch() runs the Moon flicker now, __tprMoonGlitch(150) freezes it 150 ms in,
    // __tprMoonGlitch(null) runs it live again; __tprPlayer() and __tprToScreen(x, y) help the touch runs.
    const hooks = window as unknown as {
      __tprMoonGlitch?: (holdMs?: number | null) => void;
      __tprPlayer?: () => { x: number; y: number; facing: string };
      __tprToScreen?: (x: number, y: number) => { x: number; y: number };
    };
    if (process.env.NODE_ENV !== "production") {
      hooks.__tprMoonGlitch = (holdMs) => engine.forceMoonGlitch(holdMs);
      hooks.__tprToScreen = (x, y) => {
        const at = engine.worldToCss(x, y);
        const box = canvas.getBoundingClientRect();
        return { x: box.left + at.x, y: box.top + at.y };
      };
      hooks.__tprPlayer = () => ({ x: Math.round(engine.player.x), y: Math.round(engine.player.y), facing: engine.player.facing });
    }
    engine.promptEl = promptRef.current;
    engine.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = readGame();
    engine.shards = state.shards;
    engine.linked = Boolean(state.access) || state.signedUp;
    engine.logRead = state.foundLog;
    engine.restoreBeanbag(state.beanbag);
    engine.ventOpen = state.vent;
    engine.start();
    void loadSprites().then((sprites) => {
      if (alive) engine.sprites = sprites;
    });

    // Arriving from a newsletter (#rw=) or already subscribed: straight into the room, no signup screen.
    const start = () => {
      if (!alive) return;
      const current = readGame();
      const again = wantsIntroReplay(window.location);
      if (again) setReplay(true);
      if (skipsIntro(current) && !again) {
        if (!current.seenIntro) updateGame((game) => ({ ...game, seenIntro: true }));
        engine.placeAtRig();
        engine.setMode("room");
        setPhase("room");
      } else if (engine.reducedMotion) {
        engine.snapIn();
        setPhase("terminal");
      } else {
        engine.beginIntro();
        setPhase("intro");
      }
    };

    let frame = 0;
    const link = takeFragmentParam(window.location, window.history, "rw");
    if (link) {
      const redeemed = redeemLink(link).then((result) => {
        if (!alive) return;
        if (result.ok) {
          updateGame((current) => ({
            ...current,
            access: result.access,
            lists: Array.from(new Set([...current.lists, ...result.lists])),
            source: result.source,
          }));
          addShard(1);
          setToast({ kind: "link", text: `Welcome from ${SOURCE_NAMES[result.source]} · Shard 1 of 6` });
          window.setTimeout(() => setToast((now) => (now?.kind === "link" ? null : now)), 3600);
        } else {
          setNote(`LINK REJECTED: ${result.error.toUpperCase()}`);
        }
      });
      // Someone already past the intro does not wait for the link check; a first visit does, so a
      // good link skips the signup screen and a bad one still lands on it.
      if (skipsIntro(state) || wantsIntroReplay(window.location)) frame = requestAnimationFrame(start);
      else void redeemed.then(() => (frame = requestAnimationFrame(start)));
    } else {
      frame = requestAnimationFrame(start);
    }

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      engine.stop();
      if (process.env.NODE_ENV !== "production") {
        delete hooks.__tprMoonGlitch;
        delete hooks.__tprPlayer;
        delete hooks.__tprToScreen;
      }
      engineRef.current = null;
    };
  }, [interact]);

  // Sound: the browser allows it from the first key or tap. Buttons click; the room hums, very low.
  useEffect(() => {
    const wake = () => sound.unlock();
    const onClick = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      if (!button || button.closest(".term, .bye") || button.dataset.sound === "none") return;
      sound.play("click");
    };
    window.addEventListener("pointerdown", wake, true);
    window.addEventListener("keydown", wake, true);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("pointerdown", wake, true);
      window.removeEventListener("keydown", wake, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  // Reduced motion also means a calmer soundscape: no background hum and no footsteps.
  useEffect(() => {
    sound.setHum(phase === "room" && !still);
  }, [phase, still]);

  // Keep the engine's picture of the save in step with the store.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.shards = game.shards;
    engine.linked = linked;
    engine.logRead = game.foundLog;
    engine.reducedMotion = still;
  }, [game.shards, game.foundLog, linked, still]);

  // Keyboard: walking in the room, Esc to close a panel.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (quick) {
        // Typing in the signup form never reaches the cadet.
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          closeQuick();
        }
        return;
      }
      const engine = engineRef.current;
      if (!engine) return;
      if (panel) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          closePanel();
        }
        return;
      }
      if (phase !== "room") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if ((event.key === "Enter" || event.key === " ") && target?.tagName === "BUTTON") return;
      if (engine.keyDown(event.key)) event.preventDefault();
    };
    const up = (event: KeyboardEvent) => engineRef.current?.keyUp(event.key);
    const blur = () => engineRef.current?.setPull(false);
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [panel, phase, closePanel, quick, closeQuick]);

  const onCanvasPointer = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    engineRef.current?.tap(event.clientX - rect.left, event.clientY - rect.top);
  };

  const onPadDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    engineRef.current?.setPad(Number(event.currentTarget.dataset.dx), Number(event.currentTarget.dataset.dy));
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // a pointer that is already gone cannot be captured; the pad still works
    }
  };
  const onPadUp = () => engineRef.current?.setPad(0, 0);
  const onUse = () => engineRef.current?.interactNear();
  const onPullDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    engineRef.current?.setPull(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // the pull still works without capture
    }
  };
  const onPullUp = () => engineRef.current?.setPull(false);

  const here = maps[mapId].interactables;
  const nearItem = near ? here.find((item) => item.id === near) : null;
  const verb = nearItem?.id === "hatch" && hatchOpen ? "Climb down the hatch" : nearItem?.id === "beanbag" && seated ? "Stand up" : nearItem?.verb;
  const inRoom = phase === "room" && !panel;
  const shardName = toast?.kind === "shard" ? SHARDS.find((shard) => shard.n === toast.n)?.name : null;

  const signupState = hudSignupState(game);
  const subscribeButton = (
    <button type="button" className={`hud-subscribe is-${signupState}`} onClick={openQuick} aria-haspopup="dialog">
      {signupState === "subscribed" && <span aria-hidden="true">✓ </span>}
      {hudSignupLabel(signupState)}
    </button>
  );

  return (
    <main className={`game phase-${phase} map-${mapId}`}>
      <h1 className="visually-hidden">The Platform Rewind: a room, a quantum rig and a mothership on the other end</h1>
      <div className="stage">
        <canvas ref={canvasRef} className="stage-canvas" onPointerDown={onCanvasPointer} aria-hidden="true" />
        <div ref={promptRef} className={`prompt${inRoom && nearItem ? " is-on" : ""}`} aria-hidden={!nearItem}>
          {nearItem ? (
            <>
              <kbd>E</kbd> {verb}
            </>
          ) : null}
        </div>
        {(phase === "zoom-in" || phase === "zoom-out") && <div className={`zoom-flash zoom-flash-${phase}`} aria-hidden="true" />}
        {travel && <div className="travel" aria-hidden="true" />}
      </div>

      {(phase === "room" || phase === "zoom-out") && (
        <header className="hud">
          <p className="hud-brand">The Platform Rewind{mapId === "chamber" ? " · under the floor" : ""}</p>
          <p className="hud-shards" aria-label={`${game.shards.length} of 6 shards${game.foundLog ? ", and LOG 000" : ""}`}>
            <span className="hud-gems" aria-hidden="true">
              {SHARDS.map((shard) => (
                <span key={shard.n} className={game.shards.includes(shard.n) ? "is-held" : ""} />
              ))}
            </span>
            <span className="hud-count-long">{game.shards.length} of 6 shards</span>
            <span className="hud-count-short" aria-hidden="true">
              {game.shards.length}/6
            </span>
            {game.foundLog && <span className="hud-log">+ LOG 000</span>}
          </p>
          <SoundToggle />
          <Link href="/privacy" className="hud-privacy">
            Privacy
          </Link>
          {subscribeButton}
        </header>
      )}

      {(phase === "intro" || phase === "zoom-in") && <div className="hud hud-bare">
          <SoundToggle />
          <Link href="/privacy" className="hud-privacy">
            Privacy
          </Link>
          {subscribeButton}
        </div>}

      {quick && <QuickSignup onClose={closeQuick} />}

      {phase === "room" && (
        <p className="hud-help" aria-hidden="true">
          WASD or arrows to walk · E to use or sit · hold Shift or B to pull · click to walk there
        </p>
      )}

      {(phase === "intro" || (phase === "zoom-in" && zoomKind === "terminal" && (!game.seenIntro || replay))) && (
        <button type="button" className="skip" onClick={skipIntro}>
          Skip intro
        </button>
      )}

      {phase === "room" && (
        <nav className="room-list" aria-label={mapId === "room" ? "Things in the room" : "Things in the chamber"}>
          <p>Jump to</p>
          {here.map((item) => (
            <button key={item.id} type="button" onClick={() => interact(item.id)}>
              {item.id === "hatch" && hatchOpen ? "The open hatch" : item.name}
            </button>
          ))}
        </nav>
      )}

      {phase === "room" && (
        <div className="touch" aria-hidden="true">
          <div className="dpad">
            <button type="button" className="dpad-up" data-dx="0" data-dy="-1" onPointerDown={onPadDown} onPointerUp={onPadUp} onPointerCancel={onPadUp} onLostPointerCapture={onPadUp} tabIndex={-1}>
              <span />
            </button>
            <button type="button" className="dpad-left" data-dx="-1" data-dy="0" onPointerDown={onPadDown} onPointerUp={onPadUp} onPointerCancel={onPadUp} onLostPointerCapture={onPadUp} tabIndex={-1}>
              <span />
            </button>
            <button type="button" className="dpad-right" data-dx="1" data-dy="0" onPointerDown={onPadDown} onPointerUp={onPadUp} onPointerCancel={onPadUp} onLostPointerCapture={onPadUp} tabIndex={-1}>
              <span />
            </button>
            <button type="button" className="dpad-down" data-dx="0" data-dy="1" onPointerDown={onPadDown} onPointerUp={onPadUp} onPointerCancel={onPadUp} onLostPointerCapture={onPadUp} tabIndex={-1}>
              <span />
            </button>
          </div>
          <div className="touch-buttons">
            <button type="button" className="touch-b" onPointerDown={onPullDown} onPointerUp={onPullUp} onPointerCancel={onPullUp} onLostPointerCapture={onPullUp} tabIndex={-1}>
              Pull
            </button>
            <button type="button" className={`touch-a${nearItem ? " is-ready" : ""}`} onClick={onUse} tabIndex={-1}>
              {nearItem ? (nearItem.id === "beanbag" && !seated ? "Sit" : "Use") : "A"}
            </button>
          </div>
        </div>
      )}

      {phase === "terminal" && <Terminal key={note ?? "plain"} linked={linked && !replay} still={still} note={note} onLeave={leaveTerminal} onShard={showShard} />}
      {phase === "board" && <Corkboard onLeave={leaveBoard} onPlayTape={playFromBoard} />}

      {panel === "vcr" && <TapeDeck onClose={closePanel} onShard={showShard} startWith={tape} />}
      {(panel === "tar" || panel === "trnr") && <MachinePanel id={panel} onClose={closePanel} onShard={showShard} />}
      {(panel === "partner-a" || panel === "partner-b") && <PartnerPanel id={panel} onClose={closePanel} />}
      {panel === "telescope" && <TelescopePanel onClose={closePanel} onShard={showShard} />}
      {panel === "box" && <CratePanel onClose={closePanel} />}
      {panel === "log" && <LogPanel onClose={closePanel} onFound={keepLog} />}
      {(panel === "cat" || panel === "plant" || panel === "seam" || panel === "hole" || panel === "window" || panel === "vent") && <DialogPanel id={panel} onClose={closePanel} catPlace={catPlace} />}
      {panel === "vent-exit" && <VentExitPanel onClose={closePanel} catInDuct={catPlace === "duct"} />}

      {toast && (
        <p className="toast" role="status">
          <span className="shard-gem" aria-hidden="true" />{" "}
          {toast.kind === "shard" ? `Shard ${toast.n} of 6 · ${shardName}` : toast.kind === "link" ? toast.text : "Bonus · LOG 000 kept"}
        </p>
      )}
    </main>
  );
}
