// The voices ClipForge recommends: the most used ElevenLabs library voices for narration and social
// videos (millions of characters a year), picked by ear, half men and half women per language.
// A library voice speaks without being added to the account, and its sample is a public file:
// listening costs nothing.
export const VOICE_MOODS = ["deep", "warm", "calm", "energetic", "social", "documentary"] as const;
export type VoiceMood = (typeof VOICE_MOODS)[number];

export type CuratedVoice = {
  id: string;
  language: "fr" | "en" | "de";
  name: string;
  gender: "male" | "female";
  mood: VoiceMood;
  accent: string | null;
  previewUrl: string;
};

export const CURATED_VOICES: readonly CuratedVoice[] = [
  { id: "aQROLel5sQbj1vuIVi6B", language: "fr", name: "Nicolas", gender: "male", mood: "documentary", accent: "parisian", previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/7593eab373974d1db7d45255c5986d46/voices/aQROLel5sQbj1vuIVi6B/shwzqRrR51OISZWUl7EN.mp3" },
  { id: "a5n9pJUnAhX4fn7lx3uo", language: "fr", name: "Martin Dupont", gender: "male", mood: "energetic", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/a5n9pJUnAhX4fn7lx3uo/I5TRksrWlXu6l80nTPu2.mp3" },
  { id: "TTtB1x9U8PF0Vgf20IAP", language: "fr", name: "Adrien", gender: "male", mood: "deep", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/df146f99122f420cbf20a7d419fb0c6a/voices/TTtB1x9U8PF0Vgf20IAP/AzJfEfJbqFygnLfSSUBu.mp3" },
  { id: "UBXZKOKbt62aLQHhc1Jm", language: "fr", name: "François Louis", gender: "male", mood: "warm", accent: null, previewUrl: "https://api.us.elevenlabs.io/v1/voices/UBXZKOKbt62aLQHhc1Jm/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoiR0pkb3lhUDhUYVp6M3laSENXSTJKd3VDVnN2MSIsImZpbGVuYW1lIjoiYVNseHJwZzhzOXVpMU5mZTkyaG0ubXAzIiwidGltZXN0YW1wIjoxNzk3NDE1MjAwMDAwMDAwfQ%3D%3D" },
  { id: "Jrq4GqCKqYpigdQsZRkP", language: "fr", name: "Anatole", gender: "male", mood: "social", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/user/rGt6eeOA7VZyMMnwbV1pj9dAAmC3/voices/Jrq4GqCKqYpigdQsZRkP/drGICDvcZkv4ORDhRFiI.mp3" },
  { id: "FvmvwvObRqIHojkEGh5N", language: "fr", name: "Adina", gender: "female", mood: "social", accent: null, previewUrl: "https://api.us.elevenlabs.io/v1/voices/FvmvwvObRqIHojkEGh5N/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoidlU2VFhCR1VYTFlPZWhEUEw5ZlRlZzBCMGhPMiIsImZpbGVuYW1lIjoiTTc4cHhiV1hIVkthRUtoY29lclgubXAzIiwidGltZXN0YW1wIjoxNzk3NDE1MjAwMDAwMDAwfQ%3D%3D" },
  { id: "O31r762Gb3WFygrEOGh0", language: "fr", name: "Victoria", gender: "female", mood: "calm", accent: "parisian", previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/8883bfc00193440ba374c3ecd71610b5/voices/O31r762Gb3WFygrEOGh0/x79aDNW4Q3qgJKq1svTL.mp3" },
  { id: "hFgOzpmS0CMtL2to8sAl", language: "fr", name: "Camille Martin", gender: "female", mood: "calm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/user/8RYUsFHsalUXjwVG0LjhNwH1j022/voices/hFgOzpmS0CMtL2to8sAl/Tc0DVDzUXcUJIdMbwUgD.mp3" },
  { id: "WeAAwKYcS06VmXw086yZ", language: "fr", name: "Victoria", gender: "female", mood: "deep", accent: "parisian", previewUrl: "https://api.us.elevenlabs.io/v1/voices/WeAAwKYcS06VmXw086yZ/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI5ZTc0MTgwOWMwODc0YWI0OWJlYzIwYzgzYzc4ZGNiYiIsImZpbGVuYW1lIjoiYmI5dXhLVlhHRHhNTUtSNlByZmoubXAzIiwidGltZXN0YW1wIjoxNzk3NDE1MjAwMDAwMDAwfQ%3D%3D" },
  { id: "KSyQzmsYhFbuOhqj1Xxv", language: "fr", name: "Lea", gender: "female", mood: "social", accent: null, previewUrl: "https://api.us.elevenlabs.io/v1/voices/KSyQzmsYhFbuOhqj1Xxv/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoicUNYaEFQMjFJNWJjTTVQM29NMGFud2Zmd0pjMiIsImZpbGVuYW1lIjoibXAycGdqNkxOdDRoNUZDaUQ4ejEubXAzIiwidGltZXN0YW1wIjoxNzk3NDE1MjAwMDAwMDAwfQ%3D%3D" },
  { id: "EkK5I93UQWFDigLMpZcX", language: "en", name: "James", gender: "male", mood: "deep", accent: "american", previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/48ab3aae468d4e9baded4b1693820088/voices/EkK5I93UQWFDigLMpZcX/xvjT3EK4vD3zlwfawHeV.mp3" },
  { id: "uju3wxzG5OhpWcoi3SMy", language: "en", name: "Michael C. Vincent", gender: "male", mood: "energetic", accent: "american", previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/uju3wxzG5OhpWcoi3SMy/ixYUu11jiy8LIVZidnvA.mp3" },
  { id: "wBXNqKUATyqu0RtYt25i", language: "en", name: "Adam", gender: "male", mood: "deep", accent: "american", previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/1b0aef06ad1848988df4847a8d377baf/voices/wBXNqKUATyqu0RtYt25i/92f83238-5f85-4793-ba6b-dc2cdc482735.mp3" },
  { id: "G17SuINrv2H9FC6nvetn", language: "en", name: "Christopher", gender: "male", mood: "calm", accent: "british", previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/G17SuINrv2H9FC6nvetn/ofEmJDtVvrmeL3OEs0ig.mp3" },
  { id: "MFZUKuGQUsGJPQjTS4wC", language: "en", name: "Jon", gender: "male", mood: "calm", accent: "american", previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/7bdd69d9e581481a8ea5216493271f81/voices/MFZUKuGQUsGJPQjTS4wC/xEoCh0QqT3VPBukUnnNT.mp3" },
  { id: "tnSpp4vdxKPjI9w0GnoV", language: "en", name: "Hope", gender: "female", mood: "social", accent: "american", previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/tnSpp4vdxKPjI9w0GnoV/LiIyxRT1qFJ1QJPr8sWl.mp3" },
  { id: "kPzsL2i3teMYv0FxEYQ6", language: "en", name: "Brittney", gender: "female", mood: "social", accent: "american", previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/kPzsL2i3teMYv0FxEYQ6/4sLh92VdgT3Hppimhb4W.mp3" },
  { id: "Z3R5wn05IrDiVCyEkUrK", language: "en", name: "Arabella", gender: "female", mood: "calm", accent: "american", previewUrl: "https://api.us.elevenlabs.io/v1/voices/Z3R5wn05IrDiVCyEkUrK/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI2N2FkYWRiN2QyYTk0ZjZlYWQ2NGU5NWY0NWJlMjI1NCIsImZpbGVuYW1lIjoiQ0JZS2FmbzVvbkllNTIzNHJBR1MubXAzIiwidGltZXN0YW1wIjoxNzk3NDE1MjAwMDAwMDAwfQ%3D%3D" },
  { id: "ZF6FPAbjXT4488VcRRnw", language: "en", name: "Amelia", gender: "female", mood: "energetic", accent: "british", previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/ZF6FPAbjXT4488VcRRnw/PXswrdJcgsGr8VdoVA43.mp3" },
  { id: "lxYfHSkYm1EzQzGhdbfc", language: "en", name: "Jessica Anne Bogart", gender: "female", mood: "calm", accent: "american", previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/fb1bd18708014d8d80e770df5ea11bb7/voices/lxYfHSkYm1EzQzGhdbfc/JZDpsUoP3T2VAnEEmj4l.mp3" },
  { id: "FTNCalFNG5bRnkkaP5Ug", language: "de", name: "Otto", gender: "male", mood: "calm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/FTNCalFNG5bRnkkaP5Ug/MQ8WiEa4ozV4HevPeMba.mp3" },
  { id: "re2r5d74PqDzicySNW0I", language: "de", name: "Leon Stern", gender: "male", mood: "warm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/re2r5d74PqDzicySNW0I/iNJX2tky9IQZwwbPK4hC.mp3" },
  { id: "kkJxCnlRCckmfFvzDW5Q", language: "de", name: "Alexander", gender: "male", mood: "warm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/9d5daecd4210450281f8157fe899598f/voices/kkJxCnlRCckmfFvzDW5Q/N7nzoxGsufAnISgpK2ml.mp3" },
  { id: "JiW03c2Gt43XNUQAumRP", language: "de", name: "Helmut Stieglbauer", gender: "male", mood: "calm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/f7bdadfcbeee4834b0ff20350eae8943/voices/JiW03c2Gt43XNUQAumRP/odlcYOnictt2sVQx7afc.mp3" },
  { id: "Fghah4fztZORbiKfIGAs", language: "de", name: "Thomas Schendel", gender: "male", mood: "energetic", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/dcc87f515c6d412984af5d6375d0db72/voices/Fghah4fztZORbiKfIGAs/VmEXIw8WZ82w672nKzh7.mp3" },
  { id: "dCnu06FiOZma2KVNUoPZ", language: "de", name: "Mila", gender: "female", mood: "energetic", accent: null, previewUrl: "https://api.us.elevenlabs.io/v1/voices/dCnu06FiOZma2KVNUoPZ/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI4ODU4NDQ0MTg2OGY0NDMzYTA2YmYxMTk3YWVkYTAzYSIsImZpbGVuYW1lIjoiZDhsaW1rTkVMRnRzWVZLRHVnaUYubXAzIiwidGltZXN0YW1wIjoxNzk3NDE1MjAwMDAwMDAwfQ%3D%3D" },
  { id: "7eVMgwCnXydb3CikjV7a", language: "de", name: "Lea", gender: "female", mood: "calm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/7eVMgwCnXydb3CikjV7a/zMitELWPfkgqNXLr2X9t.mp3" },
  { id: "uvysWDLbKpA4XvpD3GI6", language: "de", name: "Leonie", gender: "female", mood: "warm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/uvysWDLbKpA4XvpD3GI6/ezhAOHUNyJPqr5RGmaxn.mp3" },
  { id: "rAmra0SCIYOxYmRNDSm3", language: "de", name: "Lana Weiss", gender: "female", mood: "calm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/database/workspace/88584441868f4433a06bf1197aeda03a/voices/rAmra0SCIYOxYmRNDSm3/4wor8vO79oz4yllXCM55.mp3" },
  { id: "AnvlJBAqSLDzEevYr9Ap", language: "de", name: "Ava", gender: "female", mood: "warm", accent: null, previewUrl: "https://storage.googleapis.com/eleven-public-prod/custom/voices/AnvlJBAqSLDzEevYr9Ap/WMSO4Wuwrzy81szsGlvY.mp3" },
];

export function curatedVoices(language: string): CuratedVoice[] {
  return CURATED_VOICES.filter((voice) => voice.language === language);
}
