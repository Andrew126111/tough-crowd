// Who is listening. The page, the crowd's patience, and the AI all read from here.
// start: how interested they are before you speak. rate: how much faster or slower than usual each thing moves them.
export const CROWDS = {
  classmates: {
    name: 'Classmates', them: 'your classmates', lost: 'you lost me', loved: 'ok that was actually good', one: 'A classmate', note: 'Friendly and fair. A good place to start.',
    look: 'ok', start: 60, rate: {},
    who: 'a curious student listening to a classmate practice a talk',
    voice: 'Sound like a friendly classmate.',
    lines: {
      quiet: ['What?', 'Louder!', "Can't hear you!"], silent: ['...hello?', 'Is it over?', 'Awkward.'],
      monotone: ['*yawn*', 'So sleepy...', 'Is this a robot?'], good: ['Ooh!', 'Good point!', 'Wait, really?'],
    },
  },
  kids: {
    name: 'Little kids', them: 'little kids', lost: 'i got bored', loved: 'again!! do it again!!', one: 'A little kid', note: 'Pauses and a flat voice lose them fast, but they come back fast too.',
    look: 'keen', start: 65, rate: { silent: 1.5, monotone: 1.5, good: 1.6 },
    who: 'a curious 6-year-old listening to a big kid give a talk',
    voice: 'Sound like a 6-year-old: tiny everyday words, short, and full of wonder.',
    lines: {
      quiet: ['I can\'t HEAR!', 'Huh?', 'Talk big!'], silent: ['Are you stuck?', 'I need to pee.', 'Is it snack time?'],
      monotone: ['I\'m boooored.', 'Can we go play?', 'Sleepy...'], good: ['WOW!', 'Again! Again!', 'Whoa!'],
    },
  },
  teachers: {
    name: 'Strict teachers', them: 'strict teachers', lost: 'My mind wandered', loved: 'Well prepared. Keep it up.', one: 'A strict teacher', note: 'Hard to impress, and they can\'t stand mumbling.',
    look: 'ok', start: 45, rate: { quiet: 1.7, good: 0.75 },
    who: 'a strict but fair teacher grading a student\'s talk',
    voice: 'Sound like a strict but fair teacher: formal, exact, and direct.',
    lines: {
      quiet: ['Speak up, please.', 'Project!', 'Pardon?'], silent: ['We\'re waiting.', 'Did you prepare?', 'Go on.'],
      monotone: ['More energy.', 'Are you reading?', 'Hmm.'], good: ['Well put.', 'Good. Go on.', 'Interesting.'],
    },
  },
  teens: {
    name: 'Bored teenagers', them: 'bored teenagers', lost: 'i checked my phone', loved: 'fine. that was good', one: 'A bored teenager', note: 'Already on their phones. Win them over.',
    look: 'bored', start: 32, rate: { good: 0.4, monotone: 1.3, silent: 0.8 },
    who: 'a bored teenager who would rather be on their phone but got a little curious about the talk',
    voice: 'Sound like a teenager: casual, dry, and a bit skeptical, but never mean. No slang.',
    lines: {
      quiet: ['What did they say?', 'Can\'t hear.', 'Huh?'], silent: ['Are we done?', 'This is painful.', 'Finally, quiet.'],
      monotone: ['Same.', 'I\'m asleep.', 'How much longer?'], good: ['Okay, fair.', 'Wait, what?', 'Not bad.'],
    },
  },
};
