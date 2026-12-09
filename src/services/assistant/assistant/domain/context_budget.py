from pydantic import BaseModel, ConfigDict, Field

from assistant.domain.notebook_ops import Notebook

BUDGET_TOKENS = 6000
TURNS_KEPT = 20
LAST_TURNS = 2
LIST_MAX = 100


class Message(BaseModel):
    model_config = ConfigDict(extra='forbid')

    role: str = Field(pattern='^(user|assistant)$')
    text: str


class Diary(BaseModel):
    model_config = ConfigDict(extra='forbid')

    daily: list[str] = Field(default_factory=list, max_length=LIST_MAX)
    weekly: list[str] = Field(default_factory=list, max_length=LIST_MAX)
    monthly: list[str] = Field(default_factory=list, max_length=LIST_MAX)


class Context(BaseModel):
    model_config = ConfigDict(extra='forbid')

    notebook: Notebook = Field(default_factory=Notebook)
    diary: Diary | None = None
    followUps: list[str] = Field(default_factory=list, max_length=LIST_MAX)
    history: list[Message] = Field(default_factory=list, max_length=LIST_MAX)


def estimate(context: Context) -> int:
    chars = sum(len(n.text) for n in context.notebook.active())
    chars += sum(len(f) for f in context.followUps) + sum(len(m.text) for m in context.history)
    if context.diary:
        d = context.diary
        chars += sum(len(s) for s in (*d.daily, *d.weekly, *d.monthly))
    return chars // 3


def fit(context: Context, budget_tokens: int = BUDGET_TOKENS) -> Context:
    ctx = context.model_copy(update={'history': context.history[-TURNS_KEPT:]})
    diary = ctx.diary.model_copy() if ctx.diary else None
    ctx = ctx.model_copy(update={'diary': diary})
    if diary:
        for part in ('monthly', 'weekly', 'daily'):
            if estimate(ctx) <= budget_tokens:
                return ctx
            setattr(diary, part, [])
    if estimate(ctx) > budget_tokens and len(ctx.history) > LAST_TURNS:
        ctx = ctx.model_copy(update={'history': ctx.history[-LAST_TURNS:]})
    return ctx
