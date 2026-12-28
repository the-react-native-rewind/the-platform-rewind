import { Game } from "@/game/Game";

export default function HomePage() {
  return (
    <>
      <Game />
      <noscript>
        <div className="plain-term">
          <div className="plain-term-inner">
            <h1>The Platform Rewind</h1>
            <p>The room needs JavaScript. You can still read the two signals:</p>
            <p>
              <a href="https://thereactnativerewind.com">The React Native Rewind</a> ·{" "}
              <a href="https://theagenticrewind.com">The Agentic Rewind</a>
            </p>
            <p>
              <a href="/privacy">Privacy</a>
            </p>
          </div>
        </div>
      </noscript>
    </>
  );
}
