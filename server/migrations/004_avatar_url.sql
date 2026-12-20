-- An optional profile picture: the address of an image, or NULL for none
-- (the app then shows the contact's initials).
ALTER TABLE contacts ADD COLUMN avatar_url TEXT;
