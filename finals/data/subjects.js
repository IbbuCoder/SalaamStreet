// EVERY CLASS ON THE SITE. This is the one file to edit when the class list changes.
//
// The list is grouped: Core or Encore, then a subject (like English), then its classes
// (like English 1 Honors). The site asks in that order: Core or Encore, then the subject,
// then the class. A subject with only one class skips the last question.
//
// Each class can have:
//   name    what students see, for example "English 1 Honors".
//   filled  true when the class has real lessons, flashcards and quiz questions.
//           Leave it false (or leave it out) and the class shows "not filled in yet",
//           and the NotebookLM pop-up asking students to share notes for it.
//   file    true loads data/classes/<id>.js (the class's lessons, flashcards and quiz).
//           Copy data/classes/_template.js to start one.
//   tools   true also loads data/classes/<id>-tools.js (interactive parts, like PE / Health).
//   id      optional. Made from the name if left out ("English 1 Honors" -> english-1-honors).
//           Saved progress and data file names use it, so once a class has a data file,
//           keep its id the same (add id: "old-id" if you rename the class).
//   exam    optional final date, "YYYY-MM-DD". THIS IS THE ONE PLACE TO CHANGE A FINAL'S DATE.
//           The date shown on the class's Home, the countdown and the study plan all read it.
//   period  optional class period of the final (a number). Shown next to the date.
//
// To mark a class done: add its data file, then set file: true and filled: true.
//
// salaamstreet.com/finals: only PE / Health, copied from the NVHS_FINALS repo.
FINALS.setCatalog([
  { category: "encore", subject: "PE / Health", classes: [
    { id: "pe-health", name: "PE / Health", file: true, tools: true, filled: true, exam: "2026-12-17", period: 8 }
  ] }
]);
