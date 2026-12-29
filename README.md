# EDUCOM

**English** · [Türkçe](README.tr.md)

A school communication and learning app (TÜBİTAK 4006 prototype), built on the ATICOM messaging infrastructure. It runs in the browser and can be installed on a phone like an app. The server only needs Node.js (22.13 or later) and has no other dependencies.

## Features

- **Class groups:** Every class has a group. Only that class's teachers can post in it; students read. Under a teacher's message the teacher sees how many people have seen it ("Seen 24/31"); tapping it lists who hasn't yet. Someone who joins a class later (a new sign-up, or a student moved up at the end of the year) sees only the group's last 30 days, so last year's messages are not shown to newcomers.
- **Homework tracking:** Teachers post homework or exam dates to their own classes. Students in the class see them with the number of days left. New homework sends a phone notification to the class, and can also be announced in the class group.
  - **Unit test as homework:** A teacher can attach a unit test from the Review tab to the homework. Students take the test from the homework card and see their score there. The teacher's card shows how many students have taken it, the class average and each student's score. The first attempt after the homework was set counts, so retaking it after reading the explanations doesn't change what the teacher sees. That attempt is recorded from the first answer on: if a student leaves early, the unanswered questions count as wrong.
  - **Exam dates:** An exam card has a "Study for it" button that opens that subject's units.
  - **Add my own:** Students can add their own homework or exams, which only they can see.
  - **Evening reminder:** The evening before the due date (around 18:00), students with homework or an exam due tomorrow get a phone notification.
  - There is deliberately no "done" mark, since it would rest on the student's own word.
- **Lesson review:** Students pick a subject at their own grade level, then a unit, and solve that unit's questions; an explanation is shown after each answer. Both the questions and their choices come in a new random order each time. Units follow the order of the Ministry of National Education's (MEB) 2026-2027 yearly plans (grades 9-11: Türkiye Yüzyılı Maarif Modeli, grade 12: current curriculum). Grade 9 has at least 20 questions in each of its 38 units (763 in total); grade 10 has at least 140 questions per subject (1120 in total); grades 11 and 12 have at least 70 questions per subject (562 and 560). 3005 questions in total. Teachers can add multiple-choice or open-ended questions to any unit. Each student sees their last score in every unit; teachers see their classes' combined score per unit, with weak units (under 50%) in red. The bar in each subject row has one segment per unit, so the student sees which units are done and which are weak.
- **Lessons:** Every unit of every subject in grades 9-12 has a lesson that follows the unit's topics in order: each topic is explained, then the student answers one question on it and sees the explanation before moving to the next topic. At the end the student can go straight to the unit's test. Lessons are shown with subheadings, bullet lists, bold terms, example boxes and formula boxes rather than as a wall of text. OLY, a mascot that is the OAL logo itself with eyes and eyebrows, keeps the student company in lessons and tests: it invites them to the question, cheers at a right answer, encourages after a wrong one and comments on the result at the end of a test. 530 topics in total (grade 9: 127, grade 10: 139, grade 11: 122, grade 12: 142). Lesson answers are not saved as scores.
- **My mistakes:** Questions a student gets wrong in tests are kept. "My mistakes" at the top of the Review tab lists the wrong count per subject (Mathematics 3 wrong, Physics 5 wrong); tapping a subject opens those questions to solve again. A question leaves the list once it is answered correctly. Lesson questions are not included.
- **Progress notes:** A teacher sends a student in their class a note about how they are doing, with an overall level (very good, good, fair, needs work). Only that student sees it.
- **Chat:** Private and group chats, photos, voice messages (as recorded by Chrome, Firefox and Safari on iPhone), files (PDF, Word, Excel, PowerPoint; up to 10 MB), replies, read receipts, typing indicator, phone notifications (Chrome, Firefox, Edge and Safari; on iPhone the app must be added to the home screen). Students can't message each other; they can only write to teachers. In a group created by a teacher that has more than one student, students can only read. Anyone can delete their own messages; teachers can also delete students' messages. When the last member leaves a group, it is deleted with its photos and voice messages.
- **Deleting an account:** Users delete their account from Profile. Their test results, mistakes, personal homework and the progress notes written to them are deleted too. Messages they sent stay in the chats with their name, so conversations still make sense.
- **Appearance:** Light, dark or system theme; six colours; chat backgrounds (school emblem, grid, lined, dotted or your own photo); text size. These settings are stored separately on each phone. The app opens with a short animation in which the OAL letters of the school emblem are drawn like a thread (skipped when the phone's reduce-motion setting is on).
- Turkish and English interface.

## Roles and invite codes

Invite codes are generated by an admin in the admin panel, or from the command line by whoever runs the server. **Teacher codes start with the letter O, admin codes with Y.** Anyone who signs up with a teacher code is a teacher; an admin is a teacher who can also open the admin panel; everyone else is a student. The code puts the person straight into their class and class group. A class is created automatically when its first code is generated.

```sh
node server.js invite student 9-A 30        # 30 student codes for 9-A
node server.js invite teacher 9-A 10-B      # one code for a teacher of 9-A and 10-B
node server.js invite admin                 # one admin code; classes are optional (invite admin 9-A)
node server.js classes                      # classes and member counts
node server.js reset <username>             # gives a temporary password, signs out open sessions
node server.js remove <username>            # removes the member, keeps their old messages
node server.js backup <folder>              # backs up the database and files
node server.js move <username> 10-B         # moves a student to another class (teachers can get several)
node server.js promote                      # end of year: shows the plan; promote --yes applies it
node server.js prune 365                    # deletes photos, voice messages and files older than 365 days
node server.js remind                       # sends tomorrow's homework reminder now (it also goes out every evening)
```

Codes are single-use, valid for 7 days and printed as `ABCDE-FGHJK`. Students can type the code or tap the link next to it. Characters that are easy to confuse (O/0, I/1, L) are not used in codes, and neither is Y, so a student code never starts with O or Y.

### Admin panel

An admin sees a shield button in the top bar (in the left menu on a computer). The panel does what the commands above do, without a terminal:

- **Sign-up codes:** for students (one class, up to 200 codes at a time), teachers or other admins. Codes are shown once, with a copy button.
- **Classes:** every class with its student and teacher counts; tapping a class lists its people.
- **People:** search by name, username or class. Opening a person lets the admin change their classes, reset their password (a temporary password is shown) or remove them from the school.

The first admin code comes from the command line (`node server.js invite admin`); after that, admins can create codes for each other. `promote`, `prune` and `backup` stay command-line only, because they cannot be undone or they write to the server's disk.

## Running

```sh
npm start        # http://localhost:3001
npm test
```

On the server, set `BASE_URL=https://your-address` so the links next to the codes point to the right address. Other settings: `PORT` (3001), `HOST` (127.0.0.1), `DATA_DIR`. If you put them in a `.env` file in the EDUCOM folder (lines like `BASE_URL=https://your-address`), the `invite` and `board add` commands print the right address too; an environment variable that is set wins.

## Data

Everything lives in the `data/` folder: the database, photos, voice messages, files and the notification key. This folder is not tracked by git; don't share it with anyone. The question bank is in the `questions/` folder: one file per grade and subject (such as `9-matematik.json`) containing unit names, topics and questions. Lessons are in the `lessons/` folder with the same file names, keyed by unit name. Lesson text is plain text and its layout follows how it is written: a blank line separates paragraphs, lines under a line ending in `:` become a list, the term in a `Term: explanation` line is bold, and a paragraph starting with `Örnek:` becomes a box. Units and topics are taken from MEB's 2026-2027 draft yearly plans (Anadolu Lisesi) published at tymm.meb.gov.tr. The questions are in Turkish, except for English classes.

## Running on a Raspberry Pi

EDUCOM uses port 3001, so it can run next to other services on the same Pi. The steps below assume the user `pi` and the folder `/home/pi/EDUCOM`; change them if yours are different.

1. Copy the project to the Pi (with the command under "Updating" below).

2. Open an HTTPS address with Tailscale on port 8443:

   ```sh
   sudo tailscale funnel --bg --https=8443 3001
   ```

   The address becomes `https://<pi>.<tailnet>.ts.net:8443`.

3. Create the file `/etc/systemd/system/educom.service`:

   ```ini
   [Unit]
   Description=EDUCOM
   After=network-online.target
   Wants=network-online.target

   [Service]
   User=pi
   WorkingDirectory=/home/pi/EDUCOM
   Environment=PORT=3001
   Environment=BASE_URL=https://YOUR-PI.ts.net:8443
   ExecStart=/usr/bin/node server.js
   Restart=always
   NoNewPrivileges=true

   [Install]
   WantedBy=multi-user.target
   ```

   ```sh
   sudo systemctl daemon-reload
   sudo systemctl enable --now educom
   ```

4. Generate codes:

   ```sh
   cd /home/pi/EDUCOM && BASE_URL=https://YOUR-PI.ts.net:8443 node server.js invite teacher 9-A
   ```

## Updating

First run `npm test` on your computer. Then send the code to the Pi and restart the service. `data/` is not sent, so messages and accounts stay in place.

```sh
tar --exclude=data --exclude=.git -czf - -C ~/Desktop EDUCOM | ssh pi@PI-ADDRESS 'tar -xzf -' && ssh -t pi@PI-ADDRESS 'sudo systemctl restart educom'
```

Phones get the new version when the app is closed and reopened.
