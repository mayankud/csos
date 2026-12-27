# Decision log

The calls that shaped CSOS. Each entry has the question, the options, what was chosen, what it costs and what would change it.

## D1. What is the smallest useful version?

**Question:** a customer success manager opens the tool at nine in the morning. What should they see?

- **(a) A dashboard.** Charts for every metric. The reader still has to work out what to do.
- **(b) A health score for each account.** Easy to scan, hard to act on.
- **(c) A list of customers to contact,** with the reason and a suggested next step.

**Decision:** (c). A person with 40 accounts does not need more numbers. They need to know who to call first and what to say.

**Cost:** a manager who wants trends across the whole team will not find them here.

**What would change this:** teams that already know who to call, and struggle to report on it.

## D2. Why is there no health score?

**Question:** most tools in this space give each customer a number out of 100. Why not this one?

A score needs weights. Is a late job worth 10 points or 25? Without a history of customers who left and customers who stayed, any answer is a guess that looks like maths. A score also hides its reasons. Nobody can call a customer about a 62.

**Decision:** the list is ordered by rules that can be read out loud. Serious reasons first, then the number of reasons, then the size of the customer.

**Cost:** two customers with the same kind of trouble can land next to each other without a finer ranking between them.

**What would change this:** a year of real outcomes to fit the weights on.

## D3. What comes first when several things are wrong?

**Question:** a customer has a question nobody answered, and their orders are down 80%. What should the first call be about?

The drop is the bigger number, so the first version put it on top. A test for this case showed why that is wrong. Asking "why are you ordering less?" while their own question sits unanswered makes things worse.

**Decision:** settle what we owe before asking for what we want. Complaints, unanswered questions, late work and stuck jobs come before gone quiet and ordering less, even when the drop is the more serious of the two.

**Cost:** a large drop can sit second on the page. It is still listed, and it still moves the customer up the queue.

## D4. What does "usual" mean?

**Question:** a drop only means something against a normal level. Whose normal?

- **Each customer is compared with their own past.** A customer who orders twice a month is fine after two silent weeks. One who orders every day is not.
- **Four-week blocks, not calendar months.** Every block has 20 working days. Months do not, so a short month can look like a drop.
- **A share and a count.** Orders must be 35% down and at least 3 jobs short. A share alone turns 4 jobs falling to 2 into an alarm.
- **New customers are not judged** on a drop until they have 16 weeks of history.
- **One cause counts once.** A customer who stopped ordering has also ordered less. Only the first is listed.

**Cost:** small customers who fade slowly are the ones the checks miss most often.

## D5. How strict should the rules be?

**Question:** a strict rule misses trouble. A loose one fills the list with customers who are fine, and people stop trusting it. Where is the line?

The generator plants 17 real problems among 36 customers, along with cases that only look like problems: a planned closure, a customer who always orders rarely, a job that is two hours over. Every threshold was tried on 200 generated portfolios.

The first guesses were 4 hours for late work and 4 jobs for the smallest loss. Both changed.

| Hours past the promise | Problems caught | False alarms | Accounts per owner |
|---|---|---|---|
| 0 h | 16.0 of 17 | 3.1 | 4.8 |
| 4 h | 16.0 of 17 | 2.3 | 4.6 |
| **8 h** | 16.0 of 17 | 1.9 | 4.5 |
| 16 h | 15.8 of 17 | 1.9 | 4.4 |

Waiting a full working day before calling a job late loses nothing and removes false alarms.

| Fewest jobs lost | Problems caught | False alarms | Accounts per owner |
|---|---|---|---|
| 1 | 16.4 of 17 | 2.6 | 4.7 |
| 2 | 16.3 of 17 | 2.0 | 4.6 |
| **3** | 16.0 of 17 | 1.9 | 4.5 |
| 4 | 15.6 of 17 | 1.8 | 4.3 |

**Decision:** 8 hours and 3 jobs. The table makes a case for 2 jobs. It stays at 3 because generated orders are steadier than real ones, and two jobs fewer in a month is often chance.

**The check on that choice:** the final settings were then scored on 200 new portfolios that had played no part in choosing them.

| Held back seeds | Problems caught | False alarms | Accounts per owner |
|---|---|---|---|
| Default rules | 15.8 of 17 | 1.9 | 4.4 |

New portfolios guard against tuning to one lucky draw. They come from the same generator, so they cannot show how the rules would do on real customers.

The demo uses one fixed portfolio. It was picked because its result, 16 caught and 2 false alarms, was the most common one.

## D6. Should AI decide who is at risk?

**Question:** this looks like a job for a model. Why does version one use plain rules?

- **(a) A model predicts who will leave.** It needs many examples of customers who left and who stayed. A new tool has none.
- **(b) Rules decide, AI helps with the words.**
- **(c) Rules only.**

**Decision:** (c) now, (b) next. A rule can be read, argued with and fixed on the same day. It also sets the bar that a model has to beat.

**Where AI would come in, and what has to be true first:**

| Use | What has to be true |
|---|---|
| Reading messages for frustration that never becomes a complaint | It finds trouble the six checks miss, on messages the team has labelled, without filling the list with false alarms |
| Drafting the first version of a reply | A person sends every message, and most of the draft survives their edits |

**Guardrail:** AI may add a reason to the list. It may never remove one.

## D7. What happens when the tool is wrong?

**Question:** someone opens an account, and there is no problem. What then?

**Decision:** they close it as not a problem and pick one of four reasons. The Rules screen counts those reasons. The rules do not change by themselves.

**Why:** a rule that quietly stops firing is worse than a noisy one, because nobody notices. A person should see the pattern and decide.

## D8. What should be built next?

**Question:** false alarms cost trust. What removes the most of them?

Across the 200 held back portfolios there were 375 false alarms. 358 of them, or 95%, were planned closures that the customer had agreed in advance. The tool had no way of knowing.

**Decision:** add a planned closure date to the account. It is one field, and no threshold can do the same job.

**A caution:** the generator plants two closures in every portfolio, so that share is an assumption. Before building it, a real team should count how many of their own false alarms come from closures.
