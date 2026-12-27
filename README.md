# Tough Crowd

Practice a presentation in front of 60 people who fall asleep if you're boring.

**[Try it in your browser](https://andrew126111.github.io/tough-crowd/)**, with nothing to install. The online version has everything except the question at the end, which needs the full version below.

![The view from the stage](docs/stage.png)

## The problem

Practicing a talk alone doesn't tell you when you lost people. A wall can't look bored, and it can't ask about the part you skipped over. Tough Crowd is for students who have to present and have nobody to practice on.

## How it works

1. **Warm up.** It listens to your room, then to your normal voice, so quiet speakers are judged against themselves.
2. **Pick your crowd.** Classmates, little kids, strict teachers, or bored teenagers. Each has its own patience, comments, and way of asking questions.
3. **Talk for one or three minutes.** Bring your own talk or take a random topic. You're on stage in a 3D theater. Mumble, freeze, or go flat, and people pull out their phones and fall asleep.
4. **See where you lost them.** The crowd fills in a report card with a grade, a graph of their attention, your speed, and your filler words. It quotes roughly what you were saying when you lost them, and you can replay that moment.
5. **Take a question.** Someone raises a hand and asks about the part you explained worst. Answer out loud, and they tell you if it made sense.

Everything runs on your own computer. It's free, there's no account, and your voice isn't sent anywhere.

## How it uses AI

| Step | What does it |
|---|---|
| Hearing how you talk | Volume and pitch tracking written for this project (`engine.js`), no AI |
| Turning speech into text | Whisper, running in the browser (`listen.js`) |
| Finding the weakest part and asking about it | Gemma 3 4B, running through Ollama (`ai.js`) |
| Judging your answer | Gemma 3 4B |

```mermaid
flowchart LR
  Mic --> Engine[Volume and pitch] --> Crowd[3D crowd reacts]
  Mic --> Whisper[Speech to text] --> Gemma[Find the weakest part]
  Engine -- how each part sounded --> Gemma
  Gemma --> Question[Someone raises a hand] --> Answer[You answer out loud] --> Judge[Did it make sense?]
```

## Run the full version

You need [Node.js](https://nodejs.org) 20 or newer and [Ollama](https://ollama.com).

```bash
ollama pull gemma3:4b
npm install
npm start
```

Then open http://localhost:4823 in Chrome and allow the microphone. Ollama has to be running. You need the internet the first time, because the page downloads its 3D library, font, and speech model.

Run the tests with `npm test`.

## What we know so far

These are small checks on examples written by hand, with typed text instead of real speech:

- It picked the badly explained part in 8 of 9 short sample talks.
- It judged 6 of 8 sample answers the way we expected. It tends to be too generous. Answers that only repeat the vague words are now caught without the AI.

It hasn't been tested with a range of real voices, accents, or microphones yet. The flat-voice check is the one most likely to be wrong.
