import { useEffect, useState } from "react";

interface Edit<T> {
  base: T;
  revision?: string;
  value: T;
}

// The API returns JSON objects; compare values rather than query response identity.
function same<T>(left: T | undefined, right: T | undefined): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Preserve the reviewed revision through polling and send it with the conditional write. */
export function useServerDraft<T>(server: T | undefined, revision?: string) {
  const [edit, setEdit] = useState<Edit<T>>();
  useEffect(() => {
    if (edit && same(edit.value, server)) setEdit(undefined);
  }, [edit, server]);
  const dirty = Boolean(edit && !same(edit.value, server));
  const conflict = Boolean(
    dirty && edit && (!same(edit.base, server) || edit.revision !== revision),
  );
  const draft = dirty ? edit?.value : server;
  return {
    draft,
    revision: dirty ? edit?.revision : revision,
    dirty,
    conflict,
    setDraft: (value: T) => {
      if (!server) return;
      setEdit(
        same(value, server)
          ? undefined
          : {
              base: dirty && edit ? edit.base : server,
              revision: dirty && edit ? edit.revision : revision,
              value,
            },
      );
    },
    discard: () => setEdit(undefined),
  };
}
