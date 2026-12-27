// What the server is told of whoever has just signed in, before their classes open.
import './layer.ts';
import { promptRestoreAccount } from '../shared/sign-in.ts';

/** Opens their account, asking first about one set to be deleted. False when they leave it to be. */
export const welcome = promptRestoreAccount;
