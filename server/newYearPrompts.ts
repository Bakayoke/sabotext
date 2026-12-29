import type { Prompt } from './types.js'

/** Nyårspaketet — dras bara när temat "Nyår" är valt, aldrig i Blandat. */
export const NEW_YEAR_PROMPTS: Prompt[] = [
  {
    id: 'ny-host-late',
    recipient: { sv: 'Nyårsvärden', en: 'The New Year’s host' },
    task: {
      sv: 'Förklara varför du kommer två timmar sent',
      en: 'Explain why you’ll be two hours late',
    },
  },
  {
    id: 'ny-host-extra',
    recipient: { sv: 'Nyårsvärden', en: 'The New Year’s host' },
    task: {
      sv: 'Fråga om du får ta med fyra personer till',
      en: 'Ask if you can bring four more people',
    },
  },
  {
    id: 'ny-host-thanks',
    recipient: { sv: 'Nyårsvärden', en: 'The New Year’s host' },
    task: {
      sv: 'Tacka för igår och be om ursäkt för mattan',
      en: 'Say thanks for last night and apologize for the rug',
    },
  },
  {
    id: 'ny-host-dish',
    recipient: { sv: 'Nyårsvärden', en: 'The New Year’s host' },
    task: {
      sv: 'Erkänn att du glömt förrätten du lovade',
      en: 'Admit you forgot the starter you promised',
    },
  },
  {
    id: 'ny-midnight-ex',
    recipient: { sv: 'Ditt ex', en: 'Your ex' },
    task: {
      sv: 'Önska gott nytt år klockan 00:03. Håll det neutralt.',
      en: 'Wish them a happy new year at 12:03 am. Keep it neutral.',
    },
  },
  {
    id: 'ny-midnight-crush',
    recipient: { sv: 'Din crush', en: 'Your crush' },
    task: {
      sv: 'Fråga var de tänker stå vid tolvslaget',
      en: 'Ask where they plan to be standing at midnight',
    },
  },
  {
    id: 'ny-kiss-regret',
    recipient: { sv: 'Personen du kysste vid tolvslaget', en: 'The person you kissed at midnight' },
    task: {
      sv: 'Skriv dagen efter. Du är osäker på namnet.',
      en: 'Text the day after. You’re not sure of their name.',
    },
  },
  {
    id: 'ny-boss-midnight',
    recipient: { sv: 'Chefen', en: 'Your boss' },
    task: {
      sv: 'Rädda situationen: du skickade nyårspussar till fel chatt',
      en: 'Save the situation: you sent New Year’s kisses to the wrong chat',
    },
  },
  {
    id: 'ny-boss-jan2',
    recipient: { sv: 'Chefen', en: 'Your boss' },
    task: {
      sv: 'Förklara varför du inte kan jobba den 2 januari',
      en: 'Explain why you can’t work on January 2',
    },
  },
  {
    id: 'ny-gym-join',
    recipient: { sv: 'Gymmet', en: 'The gym' },
    task: {
      sv: 'Säg upp kortet du skaffade den 1 januari. Det är den 4 januari.',
      en: 'Cancel the membership you bought on January 1. It’s January 4.',
    },
  },
  {
    id: 'ny-resolution-friend',
    recipient: { sv: 'Din bästa kompis', en: 'Your best friend' },
    task: {
      sv: 'Berätta om ditt nyårslöfte så att de tror på det',
      en: 'Tell them your resolution so that they believe it',
    },
  },
  {
    id: 'ny-resolution-broken',
    recipient: { sv: 'Din bästa kompis', en: 'Your best friend' },
    task: {
      sv: 'Erkänn att nyårslöftet höll i elva minuter',
      en: 'Admit your resolution lasted eleven minutes',
    },
  },
  {
    id: 'ny-babysitter',
    recipient: { sv: 'Barnvakten', en: 'The babysitter' },
    task: {
      sv: 'Fråga om de kan stanna till klockan fyra',
      en: 'Ask if they can stay until four in the morning',
    },
  },
  {
    id: 'ny-neighbor-noise',
    recipient: { sv: 'Grannen', en: 'Your neighbor' },
    task: {
      sv: 'Förvarna om att det kan bli lite ljud ikväll',
      en: 'Warn them that it might get a little noisy tonight',
    },
  },
  {
    id: 'ny-neighbor-sorry',
    recipient: { sv: 'Grannen', en: 'Your neighbor' },
    task: {
      sv: 'Be om ursäkt för allsången klockan 03:40',
      en: 'Apologize for the singalong at 3:40 am',
    },
  },
  {
    id: 'ny-taxi',
    recipient: { sv: 'Taxichauffören', en: 'The taxi driver' },
    task: {
      sv: 'Beskriv var du står. Du vet inte riktigt.',
      en: 'Describe where you’re standing. You don’t really know.',
    },
  },
  {
    id: 'ny-restaurant',
    recipient: { sv: 'Restaurangen', en: 'The restaurant' },
    task: {
      sv: 'Boka bord för tolv till nyårsafton. Det är nyårsafton.',
      en: 'Book a table for twelve on New Year’s Eve. It is New Year’s Eve.',
    },
  },
  {
    id: 'ny-mum-call',
    recipient: { sv: 'Mamma', en: 'Mum' },
    task: {
      sv: 'Förklara varför du inte svarade i telefon vid tolvslaget',
      en: 'Explain why you didn’t pick up the phone at midnight',
    },
  },
  {
    id: 'ny-grandma',
    recipient: { sv: 'Mormor', en: 'Grandma' },
    task: {
      sv: 'Önska gott nytt år och svara på om du träffat någon',
      en: 'Say happy new year and answer whether you’ve met someone',
    },
  },
  {
    id: 'ny-group-plan',
    recipient: { sv: 'Nyårschatten', en: 'The New Year’s chat' },
    task: {
      sv: 'Fråga vad planen är. Klockan är 21:30.',
      en: 'Ask what the plan is. It’s 9:30 pm.',
    },
  },
  {
    id: 'ny-group-photo',
    recipient: { sv: 'Nyårschatten', en: 'The New Year’s chat' },
    task: {
      sv: 'Be alla radera en viss bild från igår',
      en: 'Ask everyone to delete a certain photo from last night',
    },
  },
  {
    id: 'ny-lost-shoe',
    recipient: { sv: 'Nyårschatten', en: 'The New Year’s chat' },
    task: {
      sv: 'Fråga om någon sett din andra sko',
      en: 'Ask if anyone has seen your other shoe',
    },
  },
  {
    id: 'ny-king',
    recipient: { sv: 'Kungen', en: 'The King' },
    task: {
      sv: 'Ge feedback på årets nyårstal',
      en: 'Give feedback on this year’s New Year’s speech',
    },
  },
  {
    id: 'ny-old-year',
    recipient: { sv: 'Året som gått', en: 'The past year' },
    task: {
      sv: 'Gör slut. Var tydlig men vänlig.',
      en: 'Break up with it. Be clear but kind.',
    },
  },
]
