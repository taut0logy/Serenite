from collections.abc import Awaitable, Callable
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response
from pydantic import Field, field_validator, model_validator

from assistant.application.contact_ports import NewContact
from assistant.application.contacts import Contacts
from assistant.application.ports import Store
from assistant.domain.contact_point import normalise_email, normalise_phone
from assistant.http.schemas import Created, Strict
from serenite_kit.jwt_verify import UserPrincipal

Label = Annotated[str, Field(min_length=1, max_length=60)]


class ContactBody(Strict):
    name: Label
    phone: str | None = None
    email: str | None = None
    senderName: Label
    acknowledged: Literal[True]

    @field_validator('phone')
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalise_phone(v) if v else None

    @field_validator('email')
    @classmethod
    def _email(cls, v: str | None) -> str | None:
        return normalise_email(v) if v else None

    @model_validator(mode='after')
    def _reachable(self) -> 'ContactBody':
        if not (self.phone or self.email):
            raise ValueError('a phone or an email is required')
        return self


class ContactOut(Strict):
    id: UUID
    name: str
    channel: Literal['sms', 'email']
    state: Literal['invited', 'accepted', 'declined', 'blocked']


class ContactList(Strict):
    contacts: list[ContactOut]


class InviteOut(Strict):
    senderName: str


class AnswerBody(Strict):
    answer: Literal['accept', 'decline', 'never']


def contact_router(
    contacts: Contacts, store: Store, user_dep: Callable[[Request], Awaitable[UserPrincipal]]
) -> APIRouter:
    router = APIRouter(prefix='/v1/assistant')
    User = Annotated[UserPrincipal, Depends(user_dep)]  # noqa: N806

    async def locale_of(user_id: str) -> Literal['en', 'bn']:
        async with store.transaction() as tx:
            persona = await tx.get_persona(user_id)
        return 'bn' if persona and persona.language == 'bn' else 'en'

    @router.post('/contacts', status_code=201)
    async def add_contact(body: ContactBody, user: User) -> Created:
        contact = NewContact(
            body.name, body.phone, body.email, body.senderName, await locale_of(user.user_id)
        )
        return Created(id=await contacts.add(user.user_id, contact))

    @router.get('/contacts')
    async def list_contacts(user: User) -> ContactList:
        rows = await contacts.list_for(user.user_id)
        return ContactList(contacts=[ContactOut(**vars(r)) for r in rows])

    @router.delete('/contacts/{contact_id}', status_code=204)
    async def remove_contact(contact_id: UUID, user: User) -> Response:
        await contacts.remove(user.user_id, contact_id)
        return Response(status_code=204)

    @router.get('/contact-invites/{token}')
    async def get_invite(token: str) -> InviteOut:
        return InviteOut(senderName=await contacts.invite_sender(token))

    @router.post('/contact-invites/{token}', status_code=204)
    async def answer_invite(token: str, body: AnswerBody) -> Response:
        await contacts.answer(token, body.answer)
        return Response(status_code=204)

    return router
