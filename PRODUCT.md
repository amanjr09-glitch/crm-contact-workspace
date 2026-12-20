# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A sales or support rep at a desk who looks up, edits and tags contacts many
times a day. They also open the workspace on a phone, so every screen must be
fully usable at phone width.

## Product Purpose

A contact workspace for a CRM: browse, search, filter, sort, view and edit
contacts, manage their tags (one at a time or in bulk), and see what recently
changed on a contact. Success is a rep finding and fixing a contact in a few
seconds, on an account holding millions of contacts.

## Operating Context

Built as a take-home assignment. A reviewer will click through each required
feature once and read the code, so every feature must be visible and easy to
find. Two people can edit the same contact at the same time.

## Capabilities and Constraints

- Search by name, email or phone; filter by tag and company; sort by name or
  created date; cursor pagination (Next / Previous, no page numbers).
- Result count is capped: beyond 10,000 it reads "10,000+".
- Bulk action: add one tag to the selected contacts on the current page.
- Saving a stale contact returns a conflict; the user must see both versions.
- No create or delete contact, no login.
- Required states: loading, no results, invalid input, failed request or save,
  conflicting update.
- Stack: React, TypeScript, Tailwind CSS, shadcn/ui components.

## Brand Commitments

The owner chose the familiar modern SaaS CRM look (in the family of Attio, Linear and
HubSpot): floating sidebar and workspace panels, top bar with breadcrumb and search,
profile column beside the content, avatar initials, tag badges with a coloured dot.
The list screen is one card (search, filters, columns, table, paging). A contact's profile
has a header with actions, the latest change, activity under tabs, and a details panel on
the right; editing is a dialog.
A few controls are placeholders for layout only and say so when clicked. Built with shadcn/ui
in its neutral palette (black, white and greys; colour only for tag dots, status and the
profile banner), set in the Geist typeface, with lucide icons.

## Product Principles

1. Function first, but the screens should look like a finished product, not a demo.
2. Familiar over surprising: a reviewer should recognise every control at a glance.
3. Never lose a user's edit silently; conflicts and failures are shown plainly.
4. Code stays simple enough to explain line by line in an interview.

## Accessibility & Inclusion

Keyboard usable, labelled form fields, visible focus, readable contrast.
