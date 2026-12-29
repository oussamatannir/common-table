# Guide

A walk through every seat and screen, for a first visit. Open https://common-table-eight.vercel.app/ and follow along. It needs no account, and nothing you type leaves your browser.

The first visit downloads about 6 MB and sets up a real database in the tab. After that it opens faster, and your changes are still there.

1. [Pick a seat](#1-pick-a-seat)
2. [Plan a week as Maya](#2-plan-a-week-as-maya)
3. [Look behind the screen](#3-look-behind-the-screen)
4. [Answer clients and write meals](#4-answer-clients-and-write-meals)
5. [Cook as Rami](#5-cook-as-rami)
6. [Restock the kitchen](#6-restock-the-kitchen)
7. [Live the week as Lina](#7-live-the-week-as-lina)
8. [Try to break it](#8-try-to-break-it)
9. [Ask the database](#9-ask-the-database)
10. [Read the map](#10-read-the-map)
11. [Move time forward, or start over](#11-move-time-forward-or-start-over)

## 1. Pick a seat

![The opening table with three places: Maya the dietitian, Rami in the kitchen and Lina the client](images/welcome.jpg)

Three people sit at one table. **Sit as Maya** is a good start. You can change seat at any time with **Dietitian**, **Kitchen**, **Client** and **Database** at the top.

A yellow button is always the obvious next step.

## 2. Plan a week as Maya

![Lina's week: seven days with three plates each, and an empty plate for Sunday dinner](images/week.jpg)

On your first visit, Maya's seat opens Lina's week. Every plate is a planned meal with its calories, and a bigger plate means more calories. The bottom row compares each day with Lina's target. Sunday dinner is still empty.

Lina is allergic to tree nuts. Choose **Walnut pesto pasta**, near the end of the list on the right:

![The plate is crossed out and a striped notice says that walnut pesto pasta contains walnuts](images/refused.jpg)

That sentence comes from the database, not from the screen. The plate stays empty.

Now choose **Lentil and vegetable soup**. The notice **The kitchen has it** confirms the plan.

| To | Press |
| --- | --- |
| Change another meal | Its plate, then a meal on the right |
| Take a meal off | Its plate, then **Remove from plate** |
| Fill every empty place at once | **Fill the gaps** |
| Take back your last change | **Undo** in the notice |

A small label such as **Served** or **Cooking** means the kitchen has started, so that meal can no longer change. "5 left" is how many portions the stock still allows.

## 3. Look behind the screen

![A drawer with the refused change: the SQL statements, their values, the error code CT001 and a rollback](images/behind.jpg)

Press **Behind this screen** (**SQL** on a phone). It lists the statements that just ran, with their values, the time they took and the database role they ran as. Your last change is on top.

## 4. Answer clients and write meals

![Maya's day: a visit request to accept, seven more things to do and the visits of today](images/today.jpg)

**Today** lists what is waiting, most urgent first: visit requests, a weight going the wrong way, a membership about to end, empty places in a week. Each line has a button that deals with it or takes you there.

![Eight clients with their allergies, meals planned, weight change and next visit](images/clients.jpg)

**Clients** shows everyone Maya looks after. Search by name or allergy, or press **Most to plan** to see who has the most empty places. Press a name to open that week.

![Twenty meals on the left and the recipe of apple cinnamon porridge on the right](images/meals.jpg)

**Meals** is the menu. Change an amount in a recipe and the calories, cost and allergens follow at once. **New meal** starts an empty one. Meals marked **Read only** were written by the other dietitian.

## 5. Cook as Rami

![Lunch service: tickets to cook, cooking and ready, with allergies and notes in plain sight](images/service.jpg)

Press **Kitchen**. **Service** shows today's tickets, with allergies in a box and the client's notes in a dark band. Choose **Breakfast**, **Lunch** or **Dinner** at the top.

Press **Start cooking** on a ticket. The ingredients leave the stock, and a notice shows each amount before and after. Then **Mark ready** and **Mark served** move the ticket along. A ticket cannot jump a step.

If something is missing, the ticket says what it is short of and links to the stock.

## 6. Restock the kitchen

![Stock levels: four ingredients will run out this week, and the shopping list costs 85 dollars](images/stock.jpg)

**Stock** compares what is in store with what the planned meals still need. The black mark on each bar is the need, and the striped part is missing.

The shopping list is worked out by the database. Change an amount if you like, then press **Receive delivery**. The bars grow and the short tickets can be cooked.

## 7. Live the week as Lina

![Lina's three meals today, with her notes and the buttons to swap, edit or skip dinner](images/my-week.jpg)

Press **Client**. **My week** shows today's three meals and, below them, the other days. As long as the kitchen has not started a meal, Lina can:

- **Swap** it for another meal
- **Add a note** for the kitchen
- **Skip** it, and take that back with **Undo skip**

![A list of meals to swap to, with a line saying one meal is left out because of the allergy](images/swap.jpg)

The swap list holds only meals that are safe for Lina and in stock.

![A weight chart from 74.0 to 71.4 kg, above the list of entries](images/progress.jpg)

**Progress** is the weight log. Enter today's weight and press **Save today**. A second entry on the same day replaces the first.

![Visits, free days and times, and the conversation with Maya](images/visits.jpg)

**Maya** is where Lina books a visit and writes messages. Pick a day and a time, then press the yellow button. The request appears on Maya's **Today** screen. After Maya accepts, it shows here as **Confirmed**.

## 8. Try to break it

![The first attempt, refused with code CT001, and the matching lines of the rule highlighted](images/break.jpg)

Press **Database**. The eight attempts on the left are things the database must never allow, such as serving a nut to someone with a nut allergy or booking a time twice. Press **Run it** to send the statement for real. You see PostgreSQL's answer and the rule that stopped it. Every attempt is rolled back, so nothing changes.

## 9. Ask the database

![A question about the most planned meals, its SQL and the answer drawn as bars](images/questions.jpg)

**Questions** has fourteen questions in plain English. Press one to see its SQL and the live answer. You can edit the SQL or write your own, then press **Run query** or Ctrl + Enter. The box can only read: it refuses changes, shows at most 200 rows and stops after 3 seconds.

## 10. Read the map

![Seventeen tables joined by lines, with the columns of the plan_entry table on the right](images/map.jpg)

**Map** draws all the tables and the links between them, read from the database itself. Press a table to see its **Columns**, **Rules** and **Rows**.

## 11. Move time forward, or start over

The demo has its own calendar, shown at the top. **Next day** closes the day: cooked meals count as served, meals nobody started are skipped, and the date moves on.

To get the original demo back, press the three dots, then **Start over**. This erases the changes you made.

## On a phone

![Four phone screens: the client's day, a week being planned, a kitchen ticket and an attempt to break a rule](images/phone.jpg)

Everything works the same way. The screens of each seat move to the bottom, and a week shows one day at a time.

## Next

- [How-to recipes](HOW-TO.md) to run it yourself
- [Architecture](ARCHITECTURE.md) to see how it is built
