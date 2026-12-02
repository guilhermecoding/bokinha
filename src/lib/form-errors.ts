import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';

type FormattedValidationNode = {
  _errors?: string[];
};

export function applySafeActionValidationErrors<
  TFieldValues extends FieldValues,
>(
  form: UseFormReturn<TFieldValues>,
  validationErrors: Record<string, unknown> | undefined
): string | null {
  if (!validationErrors) {
    return null;
  }

  for (const [key, value] of Object.entries(validationErrors)) {
    if (key === '_errors') {
      continue;
    }

    if (value && typeof value === 'object' && '_errors' in value) {
      const node = value as FormattedValidationNode;
      const firstMessage = node._errors?.[0];
      if (firstMessage) {
        form.setError(key as Path<TFieldValues>, {
          type: 'server',
          message: firstMessage,
        });
      }
    }
  }

  const rootErrors = (validationErrors as FormattedValidationNode)._errors;
  return rootErrors?.[0] ?? null;
}
