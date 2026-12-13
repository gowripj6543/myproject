import mongoose from 'mongoose';

const phoneticSchema = new mongoose.Schema(
  {
    text: { type: String, default: '' },
    audio: { type: String, default: '' },
  },
  { _id: false }
);

const definitionSchema = new mongoose.Schema(
  {
    definition: { type: String, required: true },
    example: { type: String, default: '' },
    synonyms: { type: [String], default: [] },
    antonyms: { type: [String], default: [] },
  },
  { _id: false }
);

const meaningSchema = new mongoose.Schema(
  {
    partOfSpeech: { type: String, default: '' },
    definitions: { type: [definitionSchema], default: [] },
    synonyms: { type: [String], default: [] },
    antonyms: { type: [String], default: [] },
  },
  { _id: false }
);

const wordSchema = new mongoose.Schema(
  {
    word: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phonetic: { type: String, default: '' },
    phonetics: { type: [phoneticSchema], default: [] },
    origin: { type: String, default: '' },
    meanings: { type: [meaningSchema], default: [] },
    sourceUrls: { type: [String], default: [] },
    lookupCount: { type: Number, default: 1, min: 0 },
    lastLookedUpAt: { type: Date, default: Date.now, index: true },
    isSaved: { type: Boolean, default: false, index: true },
    savedAt: { type: Date, default: null },
    note: { type: String, default: '', maxlength: 1000 },
  },
  {
    timestamps: true,
  }
);

wordSchema.index({ isSaved: 1, savedAt: -1 });

export const Word = mongoose.model('Word', wordSchema);
