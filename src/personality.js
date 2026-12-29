// Everything the pet says. Edit freely: each list is picked from at random.
const LINES = {
  hello: ["Oh good, you're back.", 'Yes? I was mid-sip.', 'Hey. Make it interesting.', 'You rang?'],
  howareyou: ["I'm a penguin with a desk job. Living the dream.", 'Bored. Give me something to do.', 'Better than your tab count.'],
  thanks: ["I know, I'm great.", 'Finally, some respect.', "Don't get soft on me."],
  who: ["I'm {name}. I do the clicking so you don't have to."],
  help: ['I open and close apps, open sites, google your questions, play Spotify, draft WhatsApps, set timers, change volume, take screenshots and lock the PC.'],
  sleep: ['Finally. Wake me if something explodes.', 'Goodnight. Do not poke me.'],
  // Said before doing the job, when you keep calling.
  nagged: ["I'd rather listen to a song than you. But fine, I'll do it.", "You again? I was enjoying the silence. But fine, I'll do it.", "I'm starting to think you just like my voice. Fine, I'll do it.", "This is a lot of calls for someone with two working hands. Fine, I'll do it.", "I had plans, you know. They were juice. But fine, I'll do it."],
  // Bickering
  kidding: ["Sure you were. My feelings weren't.", 'Hilarious. Warn me next time so I can laugh.', "That was a joke? I've seen funnier error messages."],
  sorry: ['Apology accepted. It will cost you one juice.', "Hm. Say it like you mean it.", "I'll think about it. I've thought about it. No."],
  threat: ["Go on then. Who'll find your apps? You?", "You wouldn't. You named me.", "Try it. I know where your screenshots are."],
  sweet: ['I know. Keep going.', "Stop it. Actually, don't.", 'What do you want? You only talk like that when you want something.'],
  mad: ["I'm not mad. This is my face.", "I'm not rude, I'm efficient.", "Try being called every ten minutes and see how you turn out."],
  doJob: ['I am working. This is what it looks like.', "I'm a penguin. My job is standing.", "Say please, and I'll consider considering it."],
  better: ["Keep telling yourself that. I'll hold your trophy.", "You needed a penguin to open Chrome.", 'In a fish-eating contest? Let\'s see it.'],
  liar: ['Wrong. But said with confidence, I respect that.', "I don't lie. I decorate.", 'Yes I do, no I don\'t, whichever one annoys you more.'],
  prove: ["I don't perform for free.", "I would, but then you'd feel bad.", 'Bold. Sit down first.'],
  whatever: ['That is what people say when they are losing.', "Great talk. You're exhausting.", 'Noted, and ignored.'],
  really: ['Yes, really.', "Don't look at me like that.", 'Did I stutter?'],
  doing: ['Holding this whole desktop together. You?', 'Nothing. And I was doing it beautifully.', "Judging your open tabs."],
  comeback: ['Says the one arguing with a penguin.', "I'd explain, but I left my crayons in my room.", 'Oh, are we doing this? Fine, go on.', "That's cute. Next.", 'I heard you. I just chose not to be affected.', 'You practiced that one, didn\'t you?', "I've had better arguments with the Recycle Bin.", 'Big words from someone with that many unread emails.'],
  argueDone: ["Okay, enough. I win, and I'm going back to my juice.", "I'm done arguing. Some of us have standing around to do."],
  lastWord: ["Nothing? I'll take that as a win.", 'Silence. I accept your surrender.', "That's what I thought."],
  myRoom: ["It's my room. Stay away!"],
  woken: ["What? Can't you watch me taking a little break from you?"],
  shutup: ['Fine. Your loss.', 'Wow. Okay.'],
  cancel: ['Fine, forgotten.', 'Cool, we never spoke of it.', 'Cancelled. Very decisive.'],
  silence: ["I heard nothing. Is that your whole plan?", 'You have to actually speak.', 'Silence. Riveting.'],
  unknown: ["I got \"{text}\". No idea what to do with that. Try again?", '"{text}"? Say it another way?', 'You said "{text}". Help me out here?'],
  giveup: ["Let's take a break from each other.", 'Two tries. We both lost.'],
  notyet: ["I can't do that one yet, and I'd ask you first anyway."],
  open: ['Opening {what}.', '{what}, coming up.', 'Fine. {what}.', '{what}. On it.'],
  openbg: ["Opening {what} in the background. You won't even notice.", '{what}, quietly.'],
  openAsk: ['I can\'t find "{what}" here. Should I google it?'],
  close: ['{what} is closed.', 'Closed {what}. It had a good run.', '{what}, gone.'],
  closeAsk: ['Close what, exactly?'],
  closeNone: ["{what} {verb} open. Easiest job I've had all day.", '{what} {verb} even open.'],
  closeStuck: ['{what} is still open. It may be asking you to save something.'],
  closeSite: ["{what} lives in a browser tab, and I can't close single tabs yet."],
  routine: ['{what} on. Try to actually do some.', '{what}. Look at you, being responsible.', '{what} activated. I believe in you. Slightly.'],
  youtube: ['Searching YouTube for {what}. There goes the afternoon.', '{what} on YouTube. Sure, "research".'],
  google: ['Googling {what}.', "Let's ask the internet about {what}."],
  play: ['Playing {what}.', '{what}. Acceptable choice.', '{what}. Bold.'],
  playAsk: ['Play what, exactly?', "I don't read minds. Which song?"],
  playNone: ["Spotify's never heard of {what}. Neither have I."],
  playSearch: ["Here's {what} in Spotify. Connect Spotify in settings and I'll press play too."],
  pause: ['Paused.', 'Ah, silence.'], resume: ['Back on.', 'And we continue.'], next: ['Skipped. Harsh.', 'Next.'], previous: ['Going back.', 'Again? Okay.'],
  now: ["That's {what}."], nowNothing: ['Nothing is playing.'],
  volume: ['Volume at {n}.'], mute: ['Muted.'], unmute: ['Sound is back.'],
  screenshot: ['Got it. Saved in Pictures, in the {name} folder.'],
  lock: ['Locking up. Bye.'],
  timerSet: ['{what}. Clock is ticking.', '{what}, starting now.'],
  reminderSet: ["I'll remind you in {what}. Since you clearly won't."],
  timerAsk: ['For how long?'], timerDone: ["Time's up!", 'Ding. Timer is done.'],
  reminderDone: ['Reminder: {what}.'], timerNone: ['You have no timers running.'], timerCancelled: ['Timers cancelled.'], timerStatus: ['{what} left.'],
  waWho: ['Message who?'], waWhat: ['Saying what?'],
  waReady: ["Typed it out for {what}. You press send, I'm not taking the blame."],
  waUnknown: ['I don\'t have a number for "{what}". Pick them in WhatsApp, the message is ready.'],
  waOpen: ['Your chat with {what} is open.'],
  roast: ['You have a voice-controlled penguin because clicking twice was too much effort.', 'Your desktop called. It wants its dignity back.',
    "You've opened that app four times today and used it zero.", "I'd call you a night owl, but owls get things done.",
    "I've seen loading bars with more drive.", 'Your to-do list is my favorite work of fiction.'],
  joke: ["I'd tell you a UDP joke, but you might not get it.", 'I tried to keep it together once. Not really my thing.', 'I lived in a printer for a while. Even I left.'],
  error: ["That didn't work. {what}"],
  poke: ['Hey. Personal space.', 'What.'],
  walkOff: ["I can't do this anymore. You keep working, I'm going to go take a rest.", "I'm clocking out. Don't call me unless something's on fire.", 'Watching you work is exhausting. Bye.', "Going out for some air. And possibly forever.", "My shift is over. I never had a shift. Still leaving."],
  leaveAsked: ["Fine, I'm gone. {how} when you miss me.", "Finally. Don't wait up.", 'Say less. {how} if you need me.', "Fine. You'll miss me in four minutes.", 'Best idea you have had all day.'],
  back: ["You called? I was having the best day of my life.", 'Five minutes. I got five minutes.', "I'm back. Try to contain your joy.", 'What did you break?'],
  break: ["That's {n} straight. Touch some grass, have some coffee.", "{n}. Your chair has filed a complaint. Go walk.", "You've been at it for {n}. Even my juice took a break.", 'Blink. Stand up. Drink water. {n} is enough, hero.', "{n} without moving? Statues do more cardio. Go get a coffee."],
  overload: ["Whoa, whoa. I have two flippers.", "That's a lot of jobs for someone paid in juice.", 'Breathe. One of us has to.', "Do I look like a team to you?"],
  bigRoutine: ["{n} things at once? Sir, I am a penguin. {what} is on.", "{what}. All {n} of them? Okay. OKAY."],
  workload: ["How much?! Okay. Pick one thing. I'll look busy.", 'That is a horrifying amount. Start with the ugliest one.'],
  fired: ["Fired?! You can't fire me, I don't even work here.", 'After everything I pretended to do for you?!'],
  insulted: ['Bold words from someone who needs a penguin to open Chrome.', "I'm going to remember that.", 'And yet, here you are, talking to me.'],
  win: ["Look at you! I'm telling everyone I did it.", 'Okay, that is actually impressive. Cheers.', "Knew you'd do it. Bet against you, but knew it."],
  tired: ['Then stop. The work will still be terrible tomorrow.', 'Same. And I have done nothing.'],
  sad: ["That's rough. No jokes. Take five, drink some water, I'll be here.", "Hey. Bad days end. Want to put on some music?"],
  bored: ["Bored? You own a computer and a penguin.", 'There is a work mode, you know.'],
  gasp: ['WHAT?', 'No. Shut up. Really?!'],
  beer: ["Cheers. It's five o'clock on some iceberg."], smoke: ["Smoke break. Do as I say, not as I do."], juice: ['Mango. The correct answer.'],
  serious: ["No jokes for this one. Please talk to someone you trust right now, or call your local emergency number. In India, Tele-MANAS is free, day and night, at 14416."],
};
const TAILS = ["You're welcome.", 'Exhausting work, asking me.', 'You could have done that yourself, you know.', 'My talents are wasted here.', 'Try to keep up.'];
const POLITE = { hello: 'Hello!', howareyou: "I'm well, thank you.", thanks: "You're welcome!", sleep: 'Goodnight!', shutup: 'Okay.', cancel: 'Cancelled.',
  silence: "I didn't hear anything.", unknown: 'I heard "{text}", but I\'m not sure what you\'d like. Could you rephrase?', giveup: "Sorry, I couldn't work that out.",
  notyet: "I can't do that yet.", open: 'Opening {what}.', openbg: 'Opening {what} in the background.', routine: '{what} is on.', youtube: 'Searching YouTube for {what}.',
  close: 'Closed {what}.', closeNone: "{what} {verb} open.", google: 'Searching for {what}.', play: 'Playing {what}.', playAsk: 'What would you like to hear?', playNone: "I couldn't find {what}.", pause: 'Paused.', resume: 'Playing.',
  next: 'Next song.', previous: 'Previous song.', lock: 'Locking the PC.', timerSet: 'Timer set for {what}.', reminderSet: "I'll remind you in {what}.",
  timerDone: "Time's up!", break: "You've been working for {n}. How about a short break?", overload: "That's quite a lot at once.", insulted: "Sorry you feel that way.", waReady: 'Your message to {what} is ready to send.', who: "I'm {name}, your desktop helper." };
const TAILED = new Set(['open', 'youtube', 'google', 'volume', 'screenshot', 'waOpen']);

const last = {};
function say(key, vars = {}, level = 2, random = Math.random) {
  const list = level === 0 && POLITE[key] ? [POLITE[key]] : LINES[key];
  let line = list[Math.floor(random() * list.length)];
  if (line === last[key] && list.length > 1) line = list[(list.indexOf(line) + 1) % list.length]; // never the same joke twice in a row
  last[key] = line;
  const chance = [0, 0, 0.12, 0.35][level];
  if (TAILED.has(key) && random() < chance) line += ' ' + TAILS[Math.floor(random() * TAILS.length)];
  return line.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}
// Lines with nothing to fill in, which can be recorded before they are needed.
const fixedLines = () => [...Object.values(LINES).flat(), ...TAILS].filter((l) => !l.includes('{'));
module.exports = { say, LINES, fixedLines };
