describe('lay.flatToTree', () => {
  let lay;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

  beforeAll(async () => {
    globalThis.window = { document: {} };
    ({ lay } = await import('../../src/core/lay.js'));
  });

  afterAll(() => {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      delete globalThis.window;
    }
  });

  test.each(['toString', 'constructor', 'hasOwnProperty', '__proto__'])(
    'retains a root when its missing parent ID is %s',
    (parentId) => {
      const data = [{ id: 'leaf', parentId }];
      const inheritedParent = {}[parentId];
      const originalChildren = Object.getOwnPropertyDescriptor(
        inheritedParent,
        'children',
      );

      try {
        expect(lay.flatToTree(data)).toEqual(data);
        expect(
          Object.getOwnPropertyDescriptor(inheritedParent, 'children'),
        ).toEqual(originalChildren);
      } finally {
        if (originalChildren) {
          Object.defineProperty(inheritedParent, 'children', originalChildren);
        } else {
          delete inheritedParent.children;
        }
      }
    },
  );

  test.each(['toString', 'constructor', 'hasOwnProperty', '__proto__'])(
    'attaches children to a real parent with ID %s in either input order',
    (id) => {
      const parent = { id, parentId: null };
      const child = { id: 'leaf', parentId: id };
      const expected = [{ ...parent, children: [child] }];

      expect(lay.flatToTree([parent, child])).toEqual(expected);
      expect(lay.flatToTree([child, parent])).toEqual(expected);
      expect(parent).toEqual({ id, parentId: null });
      expect(child).toEqual({ id: 'leaf', parentId: id });
    },
  );

  test('retains missing parents and assembles numeric IDs including zero', () => {
    const data = [
      { id: 2, parentId: 0 },
      { id: 0, parentId: null },
      { id: 3, parentId: 'missing' },
    ];

    expect(lay.flatToTree(data)).toEqual([
      { id: 0, parentId: null, children: [{ id: 2, parentId: 0 }] },
      { id: 3, parentId: 'missing' },
    ]);
    expect(lay.flatToTree([])).toEqual([]);
  });

  test.each(['toString', 'constructor', 'hasOwnProperty', '__proto__'])(
    'ignores inherited children fields named %s',
    (childrenKey) => {
      const data = [
        { id: 'leaf', parentId: 'parent' },
        { id: 'parent', parentId: null },
        { id: 'orphan', parentId: null },
      ];
      const original = JSON.parse(JSON.stringify(data));
      const result = lay.flatToTree(data, {
        childrenKey, // 子节点数组字段名，默认为 children
      });

      expect(result).toEqual([
        {
          id: 'parent',
          parentId: null,
          [childrenKey]: [{ id: 'leaf', parentId: 'parent' }],
        },
        { id: 'orphan', parentId: null },
      ]);
      expect(Object.hasOwn(result[0], childrenKey)).toBe(true);
      expect(Object.hasOwn(result[0][childrenKey][0], childrenKey)).toBe(false);
      expect(Object.hasOwn(result[1], childrenKey)).toBe(false);
      expect(data).toEqual(original);
    },
  );

  test.each(['children', '__proto__'])(
    'preserves multiple children in an own %s field without changing prototypes',
    (childrenKey) => {
      const data = [
        { id: 'p', parentId: null },
        { id: 'a', parentId: 'p' },
        { id: 'b', parentId: 'p' },
      ];
      const original = JSON.parse(JSON.stringify(data));
      const prototype = Object.getPrototypeOf(
        lay.flatToTree([{ id: 'probe', parentId: null }])[0],
      );
      const expected = [
        {
          id: 'p',
          parentId: null,
          [childrenKey]: [
            { id: 'a', parentId: 'p' },
            { id: 'b', parentId: 'p' },
          ],
        },
      ];

      for (const nodes of [data, [data[1], data[2], data[0]]]) {
        const result = lay.flatToTree(nodes, {
          childrenKey, // 子节点数组字段名，默认为 children
        });

        expect(result).toEqual(expected);
        expect(Object.hasOwn(result[0], childrenKey)).toBe(true);
        expect(Object.getPrototypeOf(result[0])).toBe(prototype);
        expect(
          Object.getOwnPropertyDescriptor(result[0], childrenKey),
        ).toMatchObject({
          configurable: true,
          enumerable: true,
          writable: true,
        });
        expect(JSON.parse(JSON.stringify(result))).toEqual(expected);
      }
      expect(data).toEqual(original);
    },
  );

  test('ignores inherited children arrays without modifying them', () => {
    const data = [
      { id: 'leaf', parentId: 'parent' },
      { id: 'parent', parentId: null },
      { id: 'orphan', parentId: null },
    ];
    const original = JSON.parse(JSON.stringify(data));
    // 使用源码深拷贝后的节点原型，避免与测试环境的对象原型混淆
    const prototype = Object.getPrototypeOf(
      lay.flatToTree([{ id: 'probe', parentId: null }])[0],
    );
    const originalChildren = Object.getOwnPropertyDescriptor(
      prototype,
      'children',
    );
    const inheritedChildren = [{ id: 'inherited' }];
    let result;

    try {
      Object.defineProperty(prototype, 'children', {
        configurable: true,
        enumerable: false,
        writable: true,
        value: inheritedChildren,
      });
      result = lay.flatToTree(data);
    } finally {
      if (originalChildren) {
        Object.defineProperty(prototype, 'children', originalChildren);
      } else {
        delete prototype.children;
      }
    }

    expect(result).toEqual([
      {
        id: 'parent',
        parentId: null,
        children: [{ id: 'leaf', parentId: 'parent' }],
      },
      { id: 'orphan', parentId: null },
    ]);
    expect(Object.hasOwn(result[0], 'children')).toBe(true);
    expect(result[0].children).not.toBe(inheritedChildren);
    expect(Object.hasOwn(result[0].children[0], 'children')).toBe(false);
    expect(Object.hasOwn(result[1], 'children')).toBe(false);
    expect(inheritedChildren).toEqual([{ id: 'inherited' }]);
    expect(data).toEqual(original);
  });

  test('initializes existing own children fields without changing input', () => {
    const data = [
      { id: 'parent', parentId: null, children: null },
      { id: 'leaf', parentId: 'parent', children: [{ id: 'old' }] },
    ];
    const original = JSON.parse(JSON.stringify(data));

    expect(lay.flatToTree(data)).toEqual([
      {
        id: 'parent',
        parentId: null,
        children: [{ id: 'leaf', parentId: 'parent', children: [] }],
      },
    ]);
    expect(data).toEqual(original);
  });

  test('supports custom fields and removing parent IDs without changing input', () => {
    const data = [
      { key: 'leaf', parent: '__proto__' },
      { key: '__proto__', parent: null, nodes: [{ key: 'old' }] },
      { key: 'orphan', parent: 'missing' },
    ];
    const original = JSON.parse(JSON.stringify(data));

    expect(
      lay.flatToTree(data, {
        idKey: 'key', // 节点 ID 字段名，默认为 id
        parentKey: 'parent', // 父节点 ID 字段名，默认为 parentId
        childrenKey: 'nodes', // 子节点数组字段名，默认为 children
        keepParentId: false, // 默认 true 保留父字段，false 仅删除输出节点的父字段
      }),
    ).toEqual([
      { key: '__proto__', nodes: [{ key: 'leaf' }] },
      { key: 'orphan' },
    ]);
    expect(data).toEqual(original);
  });
});
