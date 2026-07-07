import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { fsListFolderShape, fsCreateFolderShape } from '../src/tools/filestation-tools.js';
import { sysManagePackagesShape } from '../src/tools/system-tools.js';

describe('fs_list_folder input schema', () => {
  const schema = z.object(fsListFolderShape);

  it('accepts a minimal valid input', () => {
    expect(schema.safeParse({ folderPath: '/volume1/homes' }).success).toBe(true);
  });

  it('rejects input missing the required folderPath', () => {
    expect(schema.safeParse({}).success).toBe(false);
  });

  it('rejects an invalid sortDirection enum value', () => {
    expect(schema.safeParse({ folderPath: '/x', sortDirection: 'sideways' }).success).toBe(false);
  });
});

describe('fs_create_folder input schema', () => {
  const schema = z.object(fsCreateFolderShape);

  it('requires both folderPath and name', () => {
    expect(schema.safeParse({ folderPath: '/volume1/homes' }).success).toBe(false);
    expect(schema.safeParse({ name: 'new' }).success).toBe(false);
    expect(schema.safeParse({ folderPath: '/volume1/homes', name: 'new' }).success).toBe(true);
  });
});

describe('sys_manage_packages input schema', () => {
  const schema = z.object(sysManagePackagesShape);

  it('allows an empty object (list mode)', () => {
    expect(schema.safeParse({}).success).toBe(true);
  });

  it('rejects an invalid action value', () => {
    expect(schema.safeParse({ action: 'delete' }).success).toBe(false);
  });
});
