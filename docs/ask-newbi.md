# Ask Newbi

The chat in the app. Someone asks for a show, a trip, a campaign or what is waiting on
them, and gets cards back. Code: `src/app/ask/` (the app) and `api/_lib/askNewbi.js`,
`api/_lib/askModels.js` (the server, reached through `api/ai.js`).

## How an answer is made

1. The question is read on the phone (`readAsk.js`): days, city, budget, kind, mood.
2. Questions about the person's own things (what's pending, my tickets, my points, what
   do you know about me) are answered on the phone from their account. Nothing is sent.
3. How Newbi works, hello and thanks get the words written in `src/lib/askTopics.js`.
4. For anything else the app ranks what it could show and keeps the best 40
   (`shortlist.js`): what fits the question, then what suits the person, then Newbi's
   own, then what the team featured.
5. **No AI when the app understood the whole question** (`needsAi.js`). "Techno in Mumbai this
   weekend under 1000", "plan my weekend", "compare them", "arijit singh tickets" are answered by
   the app. One word it can't place ("not too loud", "rooftop", another script) and the AI is
   asked. Moods, occasions, kids, an open question for a group, and Hinglish always go to the AI:
   they need judgement, or an answer in the person's language. People never choose between the
   two. "Not quite" under the app's own answer has the AI answer it again in its place.
6. Otherwise that list and the question go to the server. The AI answers with which of them, in
   what order, in which layout, and a few words on why. It can only point at things on
   the list, so it can't invent a show, a price or a date.
7. When the AI says a question is about how Newbi works, or is something Newbi doesn't have, or is
   off topic, that is remembered for the day (`rate_limits/ask-known-…`, no question text), so
   the next person who asks the same gets it with no AI.
8. The app draws the cards from its own data (`localAnswer.js`). If no AI answers, the
   top of the app's own list is shown, so the chat never comes back empty.

## I'm going and squads

People don't find these on their own, so the chat is where they meet them
(`src/app/ask/AskGoing.jsx`):

- The big ticket in an answer has two buttons: **I'm going** (shows sold on other apps)
  and **Go with friends** (starts a squad; shows, our events and trips). A tip under the
  first such ticket says what they do, once.
- "How do squads work?" and "How does I'm going work?" are answered on the phone, step by
  step, with a ticket to try it on. The greeting and every plan offer the squads question.
- The AI's handbook explains both, and tells it to suggest a squad when someone mentions
  friends or a group.

## For fans

- **One show:** "what time do gates open for X", "who's playing", "how much", "is it 18+"
  get that show with the answer read off its listing, its facts, directions and a
  calendar file. What the listing doesn't say is said to be missing, never guessed.
- **Groups:** "for 4 of us", "me and 3 friends", "4000 total" are understood; a plan shows
  the total for the group.
- **Occasions and time of day:** a birthday, a date, a team outing, "late night",
  "afternoon". Shows that started over an hour and a half ago are left out of "tonight".
- **Surprise me**, **Something different**, **Anything like it?**
- **Spot on / Not quite** under an answer. "Not quite" offers the usual fixes as
  follow-ups. Only a count is kept (`rate_limits/ask-day-YYYY-MM-DD`: `up_vercel`,
  `down_app`, ...), never the question: it is how to tell whether a change made answers better.
- **Picks up where they left off:** the last 8 turns are kept on the device for a week
  (`askStore.js`), and a new city since the last chat is offered first.
- **Any Indian language:** the AI answers in the language and script it was asked in.

## Follows, points, taste and booking

- **Follow an artist or a venue** (`AskFollow.jsx`, `api/_lib/showFollows.js`): a chip for
  each act and the venue under a show's answer, or "tell me when X announces". Kept in
  `show_follows`. The mail worker runs `runFollowAlerts`: each show is announced once, the
  first time it is found live (shows on other apps, and our own once tickets are on sale),
  in the app and as a push (`follow-show` in `notify.js`). Daytime in India only, every
  4 hours at most, and the first run only takes note of what is already listed.
- **Points:** 5 NB points for the first question of the day, signed in
  (`grantAskPoints` in `api/_lib/nbPoints.js`). `ASK_POINTS=off` in Vercel stops it.
- **What are you into:** the greeting offers the kinds of night to tap when nothing is
  picked yet; "Change what I like" brings it back. Saved as their picks with an account
  and a city, else on the device (`askLikes.js`).
- **Booking in the chat:** a ticket for one of our own events or trips says "Book now"
  and opens the same checkout as the event's page over the chat (`AskBooking.jsx`).

## Artists

- **Asking after a person** ("who is Seedhe Maut", "prateek kuhad", "is AP Dhillon playing"):
  answered on the phone from the artists we list (`askArtist.js`, `src/app/artists`): our
  few lines about them, their Spotify and Instagram, a follow, and the shows of theirs that
  are listed, or that we haven't listed one yet (never that they have no shows). Nothing is sent to an AI.
- **Everything else:** the AI is also told what we wrote about the acts on the list and any
  the person named (`ARTISTS` in the prompt, from `saved_artists`), so "something like
  Prateek Kuhad" or "chill indie" can be matched. It can speak of an artist, never pick one.
- Explore's search box hands its question to this chat on Enter.
- The artists come from Saved artists in the admin ("On the Artists page", or a list sent
  with `scripts/send-artist-list.mjs`).

## Turning it on

| Step | Where | What |
| --- | --- | --- |
| 1 | Vercel → Project → Settings → Environment Variables | `ASK_NEWBI=on` (the server answers with AI) |
| 2 | same | Keys for at least one AI service, below |
| 3 | same | `VITE_ASK_NEWBI=on`, then redeploy (everyone sees the button) |

Before step 3 only the team (founder, super admin, developer, admin) sees the button, so
it can be tried on the live site first. Without step 1 the chat still works, with the
app's own picks and no AI.

## Who answers, in order

| # | Service | Settings | Free allowance | Our cap a day |
| --- | --- | --- | --- | --- |
| 1 | Vercel AI Gateway | `AI_GATEWAY_API_KEY`, or nothing when OIDC is on for the project | $5 of credit a month per team | 150 |
| 2 | Cloudflare Workers AI | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN` | 10,000 neurons a day | 180 |
| 3 | Gemini free tier | `GEMINI_API_KEY` (already set) | a few hundred requests a day on Flash-Lite | 300 |
| 4 | OpenRouter free models | `OPENROUTER_API_KEY` (already set) | 50 a day, or 1,000 once $10 of credit was ever bought | 45 |

A service is skipped when its key isn't set, when it has used its cap for the day, or
when it fails; the next one is asked. Caps, models and per-person limits can be changed
with the `ASK_…` variables in `.env.example`, without a deploy.

The first two don't train on what is sent (Vercel is asked per request to use only
providers that don't). The last two are free tiers that may. `ASK_FREE_TIERS=off` leaves
them out. The Privacy page names all four.

If Newbi and Ghumi share a Vercel team or a Cloudflare account, they share the free
allowance too: lower `ASK_VERCEL_A_DAY` and `ASK_CLOUDFLARE_A_DAY` to leave room.

## Limits

- One person: 40 AI answers a day signed in, 10 signed out (by a scrambled IP), and 12 in
  any ten minutes. Past that the chat carries on with the app's own picks.
- Counters are in Firestore `rate_limits` (the same collection Explore's search uses),
  with `expiresAt` for the TTL policy in `docs/campaign-outreach.md`.

## Only for Newbi

Ask Newbi can't be used as a free AI for other things (`api/_lib/askGuard.js`, `src/lib/askTopics.js`):

- Only Newbi's own pages may call it.
- Plain misuse (essays, code, translation, homework, "ignore your instructions") is refused
  before any AI is asked. The AI refuses the rest.
- The AI has no words of its own unless it picks something from the list. How Newbi works is
  answered from `HOWTO`, and everything else from `OFF_ANSWER`; what the AI wrote is thrown away.
- The list is rebuilt from our database, so nobody can hide their own text in a made-up show.
- After 4 questions in a day that aren't about Newbi, that person's AI answers stop until
  tomorrow (`ASK_OFF_A_DAY`). They still get the app's own picks.
- Something Newbi doesn't list ("opera in Shillong") is `missing`, never misuse.

Questions the app answers by itself don't count against anyone's AI answers, and still work
during a pause.

To change what is refused, edit `OFF` in `src/lib/askTopics.js`, and add the question to
`tests/askGuard.test.js`.

## The report

Admin → Home → Ask Newbi (`/admin/ask-newbi`; founder, super admin, developer, admin): what is
asked the most, what people want that isn't on Newbi, kinds, cities, days, budgets, hours, what
people did with the answers, who answered, and misuse. `api/_lib/askReport.js` keeps
`ask_days/{day}` (counts) and `ask_questions/{hash}` (the words, 90 days). Never who asked.

## Checking it

- Vercel → Logs, filter `[ask-newbi]`: one line per answer with the service, the model,
  how long it took and the layout.
- Firestore `rate_limits/ask-day-YYYY-MM-DD`: how many requests each service took that day.
- Tests: `tests/askNewbi.test.js`, `tests/askShortlist.test.js`.

## Making answers better

The handbook the AI follows is `HANDBOOK` in `api/_lib/askNewbi.js`: what is on the list,
how to choose, the layouts, how Newbi works, how to write, and worked examples. To fix a
kind of answer, add a rule or an example there. What the app picks with no AI is in
`shortlist.js` and `localAnswer.js`.
