'use server';

import { actionClient } from '@/lib/safe-action';
import { resolveLoginAccounts } from '@/services/user/user.service';
import { loginSchema } from './schema';

export const resolveLoginAccountsAction = actionClient
  .metadata({ actionName: 'resolveLoginAccounts' })
  .inputSchema(loginSchema)
  .action(async ({ parsedInput }) => {
    return resolveLoginAccounts(parsedInput.email, parsedInput.password);
  });
