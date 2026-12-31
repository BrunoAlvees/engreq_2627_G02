# 6.7 Accounts and joining an AMAP (activity diagram)

**Owner:** Leonor · **Status:** draft, to be reviewed. The section number is provisional.
Details: [T7 story file](../../../_bmad-output/implementation-artifacts/t7-accounts-and-joining.md).

The brief's user stories assume that each person already belongs to an AMAP. After the Sprint 1 presentation (16/12)
the professor asked how a person finds an AMAP and how a person who is in two AMAPs chooses one. Task **T7** answers
this with the requirements of the TP1 SRS (FR-02 to FR-08): a person creates an account, asks to join an AMAP and is
accepted by its management; a farm enters an AMAP only when the other side agrees.

## Joining an AMAP

- **Authorised:** anyone creates an account; any signed-in person asks to join an AMAP, for themselves; only the
  **managers of that AMAP** read its requests, decide them and record who left (TP1 NFR-04).
- **Notifications:** the managers are told of a new request (N8); the person is told of the decision (N9). Recording
  that a person left sends no email.
- **Precondition:** the AMAP exists on the platform.

```mermaid
flowchart TD
    subgraph P["Person (visitor, then signed in)"]
        A([Start]) --> B{Has an account?}
        B -->|no| C[Create an account:<br/>name, email, password, optional phone]
        B -->|yes| D[Sign in]
        C --> E[Choose an AMAP and accept its terms]
        D --> E
    end
    subgraph SY["System"]
        E --> V{Already a co-producer of it,<br/>or a request pending?}
        V -->|yes| X[Reject: 409]
        V -->|no| R[Save the joining request as PENDING]
        R --> N8[Email the AMAP's managers]
    end
    subgraph M["AMAP Manager (authorised: managers of that AMAP)"]
        N8 --> Q{Approve?}
    end
    subgraph SY2["System"]
        Q -->|yes| OK[Request APPROVED;<br/>the person becomes a co-producer,<br/>with the joining date]
        Q -->|no| NO[Request REJECTED]
        OK --> N9[Email the person]
        NO --> N9
    end
    N9 --> Z([End: an approved person can subscribe, US4])
```

A person who belongs to several AMAPs sees the one in use at the top of every page and changes it there; each screen
shows the data of that AMAP only. A person with no AMAP lands on the list of AMAPs. When a co-producer leaves, the
manager records the date, and the person can no longer subscribe or change anything in that AMAP, but still sees and
pays what they had subscribed; the dates feed the average time co-producers stay (US7).

## Farms entering an AMAP (FR-08)

| Case | Who starts | Who decides | Result when accepted | Emails |
|---|---|---|---|---|
| Farm not yet on the platform | A co-producer of the AMAP applies with name, region, main products and farming method | The AMAP's managers | The farm is registered, the applicant becomes its first person (role "Gestão") and the farm supplies the AMAP | Managers on the application; applicant on the decision |
| Farm already on the platform applies | A farm person with the MEMBERS permission | The AMAP's managers | The farm becomes an active supplier | Farm on the decision |
| AMAP invites a farm | The AMAP's manager | The farm (MEMBERS) | The farm becomes an active supplier | None for the invitation or the answer |

To reject a farm the managers have to write the reason. The rejection is kept with the reason and the date, and whoever
applied sees it on screen and by email. A rejected application of a new farm registers no farm. A farm already on the
platform may apply again, which replaces its previous rejection (the email sent remains in the notifications). A new
farm can only be approved while the applicant is still a co-producer of the AMAP. A farm supplies an AMAP (offers,
subscriptions) only after the acceptance.

## Forgotten password and named people

- A person asks for a password link by email. It is valid for one hour and works once; setting the new password ends
  the person's sessions. The answer is the same whether or not the email has an account.
- The FAIR administrator names the first manager of an AMAP and the first person of a farm; managers and farm people
  add others. A person without an account receives a link, valid for 7 days, to choose a password.
- The first manager FAIR names is the AMAP's **official manager**. Only the official manager can remove managers, and
  only those they added.

## Assumptions (provisional, the client has not answered)

| # | Assumption |
|---|---|
| A1 | A manager of the AMAP approves joining requests |
| A2 | Creating an account asks for name, email and password; the phone is optional; the email is not confirmed |
| A3 | Accepting the AMAP's terms is one checkbox, with the moment stored |
| A4 | The management records that a co-producer left; withdrawal with refunds is in the backlog |
| A5 | A person applies with a new farm only after being accepted as a co-producer of the AMAP (TP1 lets a producer apply directly; the group has to confirm) |

## Decisions of the group member responsible (31/12, the client has not answered)

| # | Question | Decision |
|---|---|---|
| D1 | Does a co-producer who left still see and pay what they owe? | Yes; they cannot subscribe or change |
| D2 | May a manager approve their own joining request? | Yes: a small AMAP may have a single manager |
| D3 | Is a rejected farm application kept? | Yes, with the reason, which is mandatory |
| D4 | May a farm stop supplying an AMAP on its own? | No: only the AMAP makes it inactive; in the backlog |
| D5 | How is an AMAP manager removed? | By the official manager, only those they added |

## Open points

- A manager added by someone other than the official manager cannot be removed by anyone.
- A declined or withdrawn invitation is not kept.

## For section 3 (product backlog and story map)

T7 is not one of the brief's user stories. It covers TP1 FR-02 to FR-08 as far as the ten user stories need them.
In the backlog: waiting list and maximum capacity, trial deliveries, documents and farm visit in a producer's
application, registration of an AMAP with documents, consents and data rights, withdrawal with refunds.
