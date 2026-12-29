-- Everything the app keeps. The API offers only the schema public, and nobody signed in has a right here.
create schema fv;
revoke all on schema fv from public;
