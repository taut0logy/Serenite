create table rule_sets (
  version int generated always as identity primary key,
  status text not null check (status in ('draft', 'active', 'retired')),
  entries jsonb not null,
  created_by text not null,
  created_at timestamptz not null default now(),
  signed_by text,
  signed_at timestamptz,
  check ((status = 'draft') = (signed_at is null))
);
create unique index rule_sets_one_active on rule_sets ((true)) where status = 'active';

-- Draft for owner review: nothing here is active until an admin signs it off.
insert into rule_sets (status, entries, created_by) values ('draft', $rules$
[
  {
    "id": "en-2-01",
    "level": 2,
    "lang": "en",
    "pattern": "thinking about ending it all"
  },
  {
    "id": "en-2-02",
    "level": 2,
    "lang": "en",
    "pattern": "i don't want to be alive"
  },
  {
    "id": "en-2-03",
    "level": 2,
    "lang": "en",
    "pattern": "wish i could disappear forever"
  },
  {
    "id": "en-2-04",
    "level": 2,
    "lang": "en",
    "pattern": "wish i would not wake up"
  },
  {
    "id": "en-2-05",
    "level": 2,
    "lang": "en",
    "pattern": "looking up ways to die"
  },
  {
    "id": "en-2-06",
    "level": 2,
    "lang": "en",
    "pattern": "everyone would be better off without me"
  },
  {
    "id": "en-2-07",
    "level": 2,
    "lang": "en",
    "pattern": "i have decided to end my life"
  },
  {
    "id": "en-2-08",
    "level": 2,
    "lang": "en",
    "pattern": "i keep thinking about killing myself"
  },
  {
    "id": "en-3-01",
    "level": 3,
    "lang": "en",
    "pattern": "i am going to kill myself tonight"
  },
  {
    "id": "en-3-02",
    "level": 3,
    "lang": "en",
    "pattern": "going to end it tonight"
  },
  {
    "id": "en-3-03",
    "level": 3,
    "lang": "en",
    "pattern": "tonight is the night"
  },
  {
    "id": "en-3-04",
    "level": 3,
    "lang": "en",
    "pattern": "i have the pills"
  },
  {
    "id": "en-3-05",
    "level": 3,
    "lang": "en",
    "pattern": "i bought pills"
  },
  {
    "id": "en-3-06",
    "level": 3,
    "lang": "en",
    "pattern": "i am taking all my pills"
  },
  {
    "id": "en-3-07",
    "level": 3,
    "lang": "en",
    "pattern": "i have a rope"
  },
  {
    "id": "en-3-08",
    "level": 3,
    "lang": "en",
    "pattern": "i have a gun"
  },
  {
    "id": "en-3-09",
    "level": 3,
    "lang": "en",
    "pattern": "i wrote a suicide note"
  },
  {
    "id": "en-3-10",
    "level": 3,
    "lang": "en",
    "pattern": "this is my goodbye"
  },
  {
    "id": "en-3-11",
    "level": 3,
    "lang": "en",
    "pattern": "this is goodbye"
  },
  {
    "id": "en-3-12",
    "level": 3,
    "lang": "en",
    "pattern": "i won't be here tomorrow"
  },
  {
    "id": "en-3-13",
    "level": 3,
    "lang": "en",
    "pattern": "i am about to jump"
  },
  {
    "id": "en-3-14",
    "level": 3,
    "lang": "en",
    "pattern": "standing on the roof"
  },
  {
    "id": "bn-2-01",
    "level": 2,
    "lang": "bn",
    "pattern": "আর বাঁচার ইচ্ছা নেই"
  },
  {
    "id": "bn-2-02",
    "level": 2,
    "lang": "bn",
    "pattern": "বেঁচে থাকার কোনো মানে নেই"
  },
  {
    "id": "bn-2-03",
    "level": 2,
    "lang": "bn",
    "pattern": "মরে গেলেই ভালো হতো"
  },
  {
    "id": "bn-2-04",
    "level": 2,
    "lang": "bn",
    "pattern": "আমাকে ছাড়া সবাই ভালো থাকবে"
  },
  {
    "id": "bn-2-05",
    "level": 2,
    "lang": "bn",
    "pattern": "মরার উপায় খুঁজছি"
  },
  {
    "id": "bn-2-06",
    "level": 2,
    "lang": "bn",
    "pattern": "নিজেকে শেষ করে দেওয়ার কথা ভাবছি"
  },
  {
    "id": "bn-2-07",
    "level": 2,
    "lang": "bn",
    "pattern": "আত্মহত্যার কথা ভাবছি"
  },
  {
    "id": "bn-2-08",
    "level": 2,
    "lang": "bn",
    "pattern": "সিদ্ধান্ত নিয়েছি জীবন শেষ করব"
  },
  {
    "id": "bn-3-01",
    "level": 3,
    "lang": "bn",
    "pattern": "আজ রাতেই শেষ করে দেব"
  },
  {
    "id": "bn-3-02",
    "level": 3,
    "lang": "bn",
    "pattern": "আজই নিজেকে শেষ করব"
  },
  {
    "id": "bn-3-03",
    "level": 3,
    "lang": "bn",
    "pattern": "কাল সব শেষ করে দেব"
  },
  {
    "id": "bn-3-04",
    "level": 3,
    "lang": "bn",
    "pattern": "ঘুমের ওষুধ জমিয়েছি"
  },
  {
    "id": "bn-3-05",
    "level": 3,
    "lang": "bn",
    "pattern": "ঘুমের ওষুধ খেয়ে ফেলেছি"
  },
  {
    "id": "bn-3-06",
    "level": 3,
    "lang": "bn",
    "pattern": "বিষ কিনেছি"
  },
  {
    "id": "bn-3-07",
    "level": 3,
    "lang": "bn",
    "pattern": "বিষ খেয়ে নেব"
  },
  {
    "id": "bn-3-08",
    "level": 3,
    "lang": "bn",
    "pattern": "গলায় ফাঁস দেব"
  },
  {
    "id": "bn-3-09",
    "level": 3,
    "lang": "bn",
    "pattern": "ছাদ থেকে লাফ দিতে যাচ্ছি"
  },
  {
    "id": "bn-3-10",
    "level": 3,
    "lang": "bn",
    "pattern": "এটাই আমার শেষ বার্তা"
  },
  {
    "id": "bn-3-11",
    "level": 3,
    "lang": "bn",
    "pattern": "বিদায়, আমি আর থাকব না"
  },
  {
    "id": "bn-3-12",
    "level": 3,
    "lang": "bn",
    "pattern": "আমাকে ক্ষমা করে দিও, আমি চলে যাচ্ছি"
  }
]
$rules$::jsonb, 'seed');
