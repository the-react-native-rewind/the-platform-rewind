---
title: Coding agents work best when the room is already tidy
date: 2026-12-18
category: Practice
excerpt: An agent can write a surprising amount of code. It still needs a clear brief, a small surface to change, and a human who will read the diff.
description: How we use coding agents on The Platform Rewind without handing them the keys to the whole product.
---

A coding agent is a fast pair of hands. It is not a substitute for knowing what the product is for. On The Platform Rewind we treat agents as collaborators that can move through a repository quickly, provided the room they walk into is already in order.

The useful pattern is dull, and that is the point. We write the outcome in plain language, name the files that may change, and say what must stay untouched. Then we let the agent work, and we read what it produced as if a new colleague had opened the pull request.

## Give the agent a room, not a city

Agents do their best work on a bounded change. "Add a blog that reads Markdown files" is a room. "Make the site better" is a city, and a city invites guesswork.

A good brief usually includes:

- The outcome a reader or player should notice
- The routes, APIs and analytics that must keep working
- The tone of the writing, if the change includes copy
- How we will know the work is finished: typecheck, lint, tests, a production build, and a look in the browser

> If you cannot say what "done" looks like, the agent will invent a version of done for you. It will often be plausible. It will not always be yours.

We also keep the existing product intact while a new section is being built. The game, the score quiz, the community application and the newsletter routes are the house. A blog is another door in that house, not a reason to rearrange the furniture.

## Keep a human on the diff

The first draft from an agent is a starting point. We look for three things before we trust it.

1. Does the change do what was asked, and only that?
2. Are the names, dates and claims ones we can stand behind?
3. Would a reader who never saw the brief understand the page?

Code review still matters when the author is a model. Agents are good at filling gaps with familiar patterns. Some of those patterns belong in other codebases. Our job is to keep the ones that belong here.

## A small loop that actually ships

When we pair with an agent on this site, the loop looks like this:

```ts
type AgentLoop = {
  brief: string;
  checks: Array<
    "typecheck" | "lint" | "test" | "build" | "browser"
  >;
};

export function readyToOpenPullRequest(loop: AgentLoop, passed: Set<string>) {
  return loop.checks.every((check) => passed.has(check));
}
```

The snippet is deliberately small. The habit around it is not. We run the same checks we would run for a human change, we open the page on a phone as well as a desktop, and we only then ask for review.

Agents make the first mile cheaper. The last mile is still reading, judgement and taste. That is the part we refuse to automate away.
