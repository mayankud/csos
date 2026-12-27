# CSOS: Customer Success Operating System

A daily worklist for customer success teams at B2B service companies. It shows which accounts need action, why, and who owns the next step.

It runs in the browser on synthetic data. There is no server, no login and no API key.

**[Open the live demo](https://mayankud.github.io/csos/)** · [Read the decision log](docs/decisions.md)

![The queue. 18 accounts need a next step. The first one is open on the right, with its plan and the reasons it is listed.](docs/screenshot-queue.png)

## The problem

The signs that a customer is in trouble sit in different places. Orders are in one tool, late work is in another, questions are in an inbox and complaints are in a ticket. Each sign looks small on its own. Someone has to check all of them, for every account, to notice that one customer is waiting for a reply, has two late jobs and has quietly halved their orders.

CSOS does that check and turns it into a list of calls to make.

## What it does

- **Queue.** One row for each customer that needs action, however many things are wrong. Each row has the reasons, a suggested next step and an owner. Save a plan, mark it done, or close it as not a problem.
- **Accounts.** Every customer, including the ones the checks leave alone.
- **Rules.** Move a threshold and see at once what the checks catch, what they miss and how many customers would get a call for nothing.

There are six checks: an open complaint, a question without a reply, late work, a job stuck waiting for the customer, a customer gone quiet and a customer ordering less.

## Try it

1. Open **Tallowfen Furniture**. Orders are down 55%, yet the next step is about three late jobs. The tool settles what you owe a customer before asking why they buy less.
2. Open **Plumhaven Toys**. It looks like a customer slipping away, but it is a planned closure, so this is a false alarm. Choose **Not a problem**, then open **Rules** to see it counted.
3. On **Rules**, move "Smallest loss that counts" from 3 jobs to 2. The one customer the checks missed, **Hazelquay Insurance**, now shows up.

![The Rules screen. The checks catch 16 of 17 problems with 2 false alarms, and a chart shows how that changes as one rule moves.](docs/screenshot-rules.png)

## How well do the checks work?

The generator first decides which customers have a real problem and then writes their records. The checks never see that answer, so they can be scored against it.

| Held back seeds | Problems caught | False alarms | Accounts per owner |
|---|---|---|---|
| Default rules | 15.8 of 17 | 1.9 | 4.4 |

This is the average over 200 generated portfolios that were not used to choose the thresholds. The demo shows a typical one: 16 of 17 caught, 1 missed and 2 false alarms.

The numbers show how the rules trade off against each other. They do not show how well the rules would work on real customers. That takes real outcomes.

## What comes next

1. **A planned closure date.** In the evaluation, 95% of false alarms are customers who had said in advance that they would be closed. A date field fixes that. A cleverer threshold does not.
2. **Outcomes.** Record whether each call changed anything, so the rules can be tuned on results.
3. **AI, where it earns its place.** Reading the tone of messages, and drafting the first version of a reply. The [decision log](docs/decisions.md#d6-should-ai-decide-who-is-at-risk) says what has to be true first.

## Run it

You need Node 20 or later for the tests, and any static file server for the app. There is nothing to install.

```bash
npm start            # http://localhost:8080
npm test             # unit tests, including checks on the results quoted here
npm run evaluate     # scores the checks on 400 generated portfolios
```

## Project structure

```
site/                 the app, and the only folder that is published
  js/generate.js      invents the customers and their records
  js/clock.js         working time, with pauses
  js/checks.js        the six checks and their thresholds
  js/queue.js         levels, order and suggested next steps
  js/evaluate.js      scores the checks against the planted problems
  js/app.js           the three screens
scripts/evaluate.mjs  the evaluation behind the numbers above
tests/                unit tests
```

## Limits

- The data is invented. Names, owners, jobs and complaints come from a random generator, and any match with a real company is a coincidence.
- Nothing is saved. Reloading the page starts the demo again.
- Public holidays are not modelled, and nothing is connected to a CRM, an inbox or a ticketing tool.

## How I used AI

I set the problem and the scope: one list, one row per customer, a reason and an owner on every row, and plain rules before any model. AI tools wrote the code and the first drafts of the documents. The reasoning behind each call is in the [decision log](docs/decisions.md).

## License

MIT
