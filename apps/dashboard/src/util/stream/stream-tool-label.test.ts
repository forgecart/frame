import assert from "node:assert/strict";
import { test } from "node:test";

import {
  type ToolReach,
  type ToolWords,
  wordsOfCall,
  wordsOfFinishedStep,
} from "./stream-tool-label.ts";

type Sentences = readonly [
  running: string,
  done: string,
  failed: string,
  unfinished: string,
];

const ABOUT = "apps/storefront/src/app/about/page.tsx";

const A_FILE: Sentences = [
  "Changing a file",
  "Changed a file",
  "Could not change a file",
  "Did not finish changing a file",
];

const THE_ABOUT_PAGE: Sentences = [
  "Changing the About page",
  "Changed the About page",
  "Could not change the About page",
  "Did not finish changing the About page",
];

const A_CALL: Sentences = [
  "Making a call of the engine",
  "Made a call of the engine",
  "Could not make a call of the engine",
  "Did not finish making a call of the engine",
];

const A_TOOL: Sentences = [
  "Using a tool",
  "Used a tool",
  "Could not use a tool",
  "Did not finish using a tool",
];

/** The engine looks for a call or tells about one, as the JSON text of its input. */
const asking = (fields: Readonly<Record<string, unknown>>): string =>
  JSON.stringify(fields);

/** The engine makes these calls, as the JSON text of its input. */
const calling = (...names: readonly string[]): string =>
  JSON.stringify({
    do: "call",
    calls: names.map((call) => ({ call, input: {} })),
  });

/** What the engine keeps of an input: its first 16,384 characters. */
const cut = (input: unknown): string => {
  const whole = JSON.stringify(input);
  assert.ok(whole.length > 16_384);
  return whole.slice(0, 16_384);
};

const wordsIn = (
  [running, done, failed, unfinished]: Sentences,
  icon: string,
): ToolWords => ({ running, done, failed, unfinished, icon });

test("CPNL-0131 each of the ten tools has its sentence in four forms, its icon and its detail", () => {
  const rows: readonly (readonly [
    tool: string,
    input: Readonly<Record<string, unknown>>,
    sentences: Sentences,
    icon: string,
    detail: string | null,
  ])[] = [
    [
      "read_file",
      { path: ABOUT },
      [
        "Reading the About page",
        "Read the About page",
        "Could not read the About page",
        "Did not finish reading the About page",
      ],
      "lucide--file-text",
      ABOUT,
    ],
    [
      "list_files",
      { path: "apps/storefront" },
      [
        "Listing files",
        "Listed files",
        "Could not list files",
        "Did not finish listing files",
      ],
      "lucide--folder-search",
      "apps/storefront",
    ],
    [
      "list_files",
      {},
      [
        "Listing files",
        "Listed files",
        "Could not list files",
        "Did not finish listing files",
      ],
      "lucide--folder-search",
      null,
    ],
    [
      "search_files",
      { text: "Add to cart", path: "apps/storefront" },
      [
        "Searching the files",
        "Searched the files",
        "Could not search the files",
        "Did not finish searching the files",
      ],
      "lucide--text-search",
      "Add to cart",
    ],
    [
      "write_file",
      { path: ABOUT, text: "About" },
      THE_ABOUT_PAGE,
      "lucide--file-plus",
      ABOUT,
    ],
    [
      "write_file",
      { path: "apps/storefront/public/hero.png" },
      A_FILE,
      "lucide--file-plus",
      "apps/storefront/public/hero.png",
    ],
    [
      "edit_file",
      { path: ABOUT },
      THE_ABOUT_PAGE,
      "lucide--file-pen-line",
      ABOUT,
    ],
    [
      "delete_file",
      { path: ABOUT },
      [
        "Removing the About page",
        "Removed the About page",
        "Could not remove the About page",
        "Did not finish removing the About page",
      ],
      "lucide--trash-2",
      ABOUT,
    ],
    [
      "run_command",
      { command: "pnpm run types" },
      [
        "Running a command",
        "Ran a command",
        "Could not run a command",
        "Did not finish running a command",
      ],
      "lucide--square-terminal",
      "pnpm run types",
    ],
    [
      "read_command",
      { command: "7" },
      [
        "Reading what a command wrote",
        "Read what a command wrote",
        "Could not read what a command wrote",
        "Did not finish reading what a command wrote",
      ],
      "lucide--scroll-text",
      null,
    ],
    [
      "end_command",
      { command: "7" },
      [
        "Ending a command",
        "Ended a command",
        "Could not end a command",
        "Did not finish ending a command",
      ],
      "lucide--ban",
      null,
    ],
    [
      "finish_step",
      { title: "A new About page" },
      [
        "Putting it live",
        "Put it live",
        "Could not put it live",
        "Did not finish putting it live",
      ],
      "lucide--circle-check",
      "A new About page",
    ],
  ];
  for (const [tool, input, sentences, icon, detail] of rows) {
    const label = wordsOfCall(tool, JSON.stringify(input));
    assert.deepEqual(label.words, wordsIn(sentences, icon), tool);
    assert.equal(label.detail, detail, tool);
  }
});

test("CPNL-0133 a call of the engine reads as what its name says, with the article of one thing and none of several", () => {
  const rows: readonly (readonly [
    name: string,
    sentences: Sentences,
    icon: string,
  ])[] = [
    [
      "forgecart.catalog.v1.ProductService/UpdateProduct",
      [
        "Updating a product",
        "Updated a product",
        "Could not update a product",
        "Did not finish updating a product",
      ],
      "lucide--pencil",
    ],
    [
      "ListOrders",
      [
        "Listing orders",
        "Listed orders",
        "Could not list orders",
        "Did not finish listing orders",
      ],
      "lucide--list",
    ],
    [
      "BatchUpdateProducts",
      [
        "Updating products",
        "Updated products",
        "Could not update products",
        "Did not finish updating products",
      ],
      "lucide--pencil",
    ],
    [
      "CreateApiKey",
      [
        "Creating an API key",
        "Created an API key",
        "Could not create an API key",
        "Did not finish creating an API key",
      ],
      "lucide--plus",
    ],
    [
      "DeleteOrdersOfCustomer",
      [
        "Deleting orders",
        "Deleted orders",
        "Could not delete orders",
        "Did not finish deleting orders",
      ],
      "lucide--trash-2",
    ],
    [
      "admin.channel.get",
      [
        "Looking up a channel",
        "Looked up a channel",
        "Could not look up a channel",
        "Did not finish looking up a channel",
      ],
      "lucide--search",
    ],
    [
      "admin.order.list",
      [
        "Listing orders",
        "Listed orders",
        "Could not list orders",
        "Did not finish listing orders",
      ],
      "lucide--list",
    ],
    [
      "admin.media.list",
      [
        "Listing media",
        "Listed media",
        "Could not list media",
        "Did not finish listing media",
      ],
      "lucide--list",
    ],
    [
      "UpdateFacet",
      [
        "Updating a product filter",
        "Updated a product filter",
        "Could not update a product filter",
        "Did not finish updating a product filter",
      ],
      "lucide--pencil",
    ],
    [
      "CreateUser",
      [
        "Creating a user",
        "Created a user",
        "Could not create a user",
        "Did not finish creating a user",
      ],
      "lucide--plus",
    ],
    [
      "CreateUpload",
      [
        "Creating an upload",
        "Created an upload",
        "Could not create an upload",
        "Did not finish creating an upload",
      ],
      "lucide--plus",
    ],
    [
      "GetAddress",
      [
        "Looking up an address",
        "Looked up an address",
        "Could not look up an address",
        "Did not finish looking up an address",
      ],
      "lucide--search",
    ],
    [
      "GetStock",
      [
        "Looking up stock",
        "Looked up stock",
        "Could not look up stock",
        "Did not finish looking up stock",
      ],
      "lucide--search",
    ],
    [
      "SubscribeOrders",
      [
        "Subscribing to orders",
        "Subscribed to orders",
        "Could not subscribe to orders",
        "Did not finish subscribing to orders",
      ],
      "lucide--play",
    ],
  ];
  for (const [name, sentences, icon] of rows) {
    const label = wordsOfCall("engine", calling(name));
    assert.deepEqual(label.words, wordsIn(sentences, icon), name);
    assert.equal(label.detail, name);
  }
});

test("a name that holds a verb alone is about the part in front of it, several behind a list or a batch", () => {
  for (const [name, running] of [
    ["forgecart.catalog.v1.ProductService/Get", "Looking up a product"],
    ["forgecart.catalog.v1.ProductService/List", "Listing products"],
    ["forgecart.catalog.v1.ProductService/BatchGet", "Looking up products"],
    ["forgecart.catalog.v1.ProductService/ListByChannel", "Listing products"],
    ["admin.category.list", "Listing categories"],
    ["admin.address.list", "Listing addresses"],
    ["admin.orders.list", "Listing orders"],
    ["admin.facet.list", "Listing product filters"],
    ["admin.facetValue.list", "Listing filter values"],
    ["admin.acf.list", "Listing custom fields"],
    ["admin.stock.batchUpdate", "Updating stock"],
  ] as const)
    assert.equal(
      wordsOfCall("engine", calling(name)).words.running,
      running,
      name,
    );
});

test("one thing has the article that its first sound asks for", () => {
  for (const [name, running] of [
    ["GetOrderByCode", "Looking up an order"],
    ["CreateExperiment", "Creating an A/B test"],
    ["CreateSeoReport", "Creating an SEO report"],
    ["GetSku", "Looking up an SKU"],
    ["GetXmlFeed", "Looking up an XML feed"],
    ["GetUnit", "Looking up a unit"],
    ["GetUrl", "Looking up a URL"],
    ["GetUiText", "Looking up a UI text"],
    ["GetOrderStatus", "Looking up an order status"],
    ["GetAnalysis", "Looking up an analysis"],
    ["UpdatePageContent", "Updating page content"],
    ["AcknowledgeAlert", "Acknowledging an alert"],
    ["AnswerQuestion", "Answering a question"],
    ["PrepareImport", "Preparing an import"],
    ["RestoreProduct", "Restoring a product"],
  ] as const)
    assert.equal(
      wordsOfCall("engine", calling(name)).words.running,
      running,
      name,
    );
});

test("CPNL-0134 a name that the rule does not know is a call of the engine, with the name as its detail", () => {
  const rows: readonly (readonly [input: string, detail: string | null])[] = [
    [calling("availableStock"), "availableStock"],
    [calling("WatchOrders"), "WatchOrders"],
    [calling("list"), "list"],
    [calling("Update Product"), "Update Product"],
    [calling("a/b/GetOrder"), "a/b/GetOrder"],
    [asking({ do: "call", calls: [{ input: {} }] }), null],
    [asking({ do: "call", calls: [null] }), null],
    [asking({ do: "call", calls: [] }), null],
    [asking({ do: "call" }), null],
  ];
  for (const [input, detail] of rows) {
    const label = wordsOfCall("engine", input);
    assert.deepEqual(label.words, wordsIn(A_CALL, "lucide--database"), input);
    assert.equal(label.detail, detail, input);
    assert.equal("parts" in label, false, input);
  }
});

test("CPNL-0135 several calls in one are counted, and each has its own words in their order", () => {
  assert.deepEqual(
    wordsOfCall(
      "engine",
      calling("UpdateProduct", "ListOrders", "availableStock"),
    ),
    {
      words: {
        running: "Making 3 changes",
        done: "Made 3 changes",
        failed: "Could not make 3 changes",
        unfinished: "Did not finish making 3 changes",
        icon: "lucide--database",
      },
      detail: null,
      acts: "shop",
      parts: [
        {
          words: {
            running: "Updating a product",
            done: "Updated a product",
            failed: "Could not update a product",
            unfinished: "Did not finish updating a product",
            icon: "lucide--pencil",
          },
          detail: "UpdateProduct",
        },
        {
          words: {
            running: "Listing orders",
            done: "Listed orders",
            failed: "Could not list orders",
            unfinished: "Did not finish listing orders",
            icon: "lucide--list",
          },
          detail: "ListOrders",
        },
        {
          words: wordsIn(A_CALL, "lucide--database"),
          detail: "availableStock",
        },
      ],
    },
  );

  const looking = wordsOfCall(
    "engine",
    calling("GetOrder", "ListOrders", "GetChannel"),
  );
  assert.deepEqual(looking.words, {
    running: "Looking up 3 things",
    done: "Looked up 3 things",
    failed: "Could not look up 3 things",
    unfinished: "Did not finish looking up 3 things",
    icon: "lucide--search",
  });
  assert.equal(looking.detail, null);
  assert.deepEqual(
    looking.parts?.map(({ words, detail }) => [words.running, detail]),
    [
      ["Looking up an order", "GetOrder"],
      ["Listing orders", "ListOrders"],
      ["Looking up a channel", "GetChannel"],
    ],
  );

  assert.equal("parts" in wordsOfCall("engine", calling("GetOrder")), false);
});

test("CPNL-0136 looking for a call and reading about one have words of their own, and without an input the tool alone speaks", () => {
  const rows: readonly (readonly [
    tool: string,
    input: string | null,
    sentences: Sentences,
    icon: string,
    detail: string | null,
  ])[] = [
    [
      "engine",
      asking({ do: "find", words: "change a price" }),
      [
        "Looking for the right call",
        "Looked for the right call",
        "Could not look for the right call",
        "Did not finish looking for the right call",
      ],
      "lucide--search",
      "change a price",
    ],
    [
      "engine",
      asking({ do: "read", call: "UpdateProduct" }),
      [
        "Reading how a call is made",
        "Read how a call is made",
        "Could not read how a call is made",
        "Did not finish reading how a call is made",
      ],
      "lucide--book-open",
      "UpdateProduct",
    ],
    ["engine", null, A_CALL, "lucide--database", null],
    ["write_file", null, A_FILE, "lucide--file-plus", null],
  ];
  for (const [tool, input, sentences, icon, detail] of rows) {
    const label = wordsOfCall(tool, input);
    assert.deepEqual(label.words, wordsIn(sentences, icon), sentences[0]);
    assert.equal(label.detail, detail, sentences[0]);
  }
});

test("CPNL-0137 a tool that nobody knows is a tool, with its name in words as its detail", () => {
  for (const [tool, detail] of [
    ["browser_click", "browser click"],
    ["constructor", "constructor"],
    ["StartWorkflow", "start workflow"],
    ["", null],
  ] as const)
    assert.deepEqual(
      wordsOfCall(tool, "{}"),
      { words: wordsIn(A_TOOL, "lucide--wrench"), detail },
      tool,
    );
});

test("CPNL-0138 the detail is one line, whole up to 120 characters and cut with a sign behind it", () => {
  for (const [command, detail] of [
    ["pnpm  run\n types", "pnpm run types"],
    ["  pnpm run types\n", "pnpm run types"],
    [" \n ", null],
    ["y".repeat(120), "y".repeat(120)],
    ["y".repeat(121), `${"y".repeat(119)}…`],
  ] as const)
    assert.equal(
      wordsOfCall("run_command", JSON.stringify({ command })).detail,
      detail,
      command,
    );
});

test("CPNL-0139 an input that cannot be read gives no error, and one that was cut still gives what stands in front of the cut", () => {
  const text = `"path": "elsewhere.ts"\n`.repeat(1000).slice(0, 20_000);
  const rows: readonly (readonly [
    tool: string,
    input: string,
    sentences: Sentences,
    icon: string,
    detail: string | null,
  ])[] = [
    ["write_file", "", A_FILE, "lucide--file-plus", null],
    ["write_file", "{", A_FILE, "lucide--file-plus", null],
    ["write_file", "7", A_FILE, "lucide--file-plus", null],
    ["write_file", "[]", A_FILE, "lucide--file-plus", null],
    ["write_file", "null", A_FILE, "lucide--file-plus", null],
    ["write_file", '{"path":3}', A_FILE, "lucide--file-plus", null],
    // The text in front of the cut is no JSON of its own.
    ["write_file", '{"path":"\\x","te', A_FILE, "lucide--file-plus", null],
    ["write_file", '{"path":"apps/st', A_FILE, "lucide--file-plus", null],
    [
      "write_file",
      `{"path":"${"\\n".repeat(10_000_000)}`,
      A_FILE,
      "lucide--file-plus",
      null,
    ],
    [
      "write_file",
      cut({ path: ABOUT, text }),
      THE_ABOUT_PAGE,
      "lucide--file-plus",
      ABOUT,
    ],
    // What is written in a file is no field, also where it reads like one.
    [
      "write_file",
      cut({ text, path: ABOUT }),
      A_FILE,
      "lucide--file-plus",
      null,
    ],
    [
      "engine",
      cut({
        do: "call",
        calls: [
          { call: "UpdateProduct", input: { text } },
          { call: "ListOrders", input: {} },
        ],
      }),
      A_CALL,
      "lucide--database",
      "UpdateProduct",
    ],
  ];
  for (const [tool, input, sentences, icon, detail] of rows) {
    const label = wordsOfCall(tool, input);
    const said = `${tool} ${input.slice(0, 40)}`;
    assert.deepEqual(label.words, wordsIn(sentences, icon), said);
    assert.equal(label.detail, detail, said);
    assert.equal("parts" in label, false, said);
  }
});

test("CPNL-0140 what changes a file reaches the site, what changes data reaches the shop, and what only looks reaches nothing", () => {
  const rows: readonly (readonly [
    tool: string,
    input: string | null,
    acts: ToolReach | null,
  ])[] = [
    ["write_file", "{}", "site"],
    ["edit_file", "{}", "site"],
    ["delete_file", "{}", "site"],
    ["finish_step", "{}", "site"],
    ["engine", calling("UpdateProduct"), "shop"],
    ["engine", calling("availableStock"), "shop"],
    ["engine", '{"do":"call","calls":[{"call":"ListOrders","inp', "shop"],
    ["engine", calling(), "shop"],
    ["engine", "{}", "shop"],
    ["engine", calling("ListOrders", "UpdateProduct"), "shop"],
    ["engine", calling("ListOrders", "availableStock"), "shop"],
    ["read_file", "{}", null],
    ["list_files", "{}", null],
    ["search_files", "{}", null],
    ["run_command", "{}", null],
    ["read_command", "{}", null],
    ["end_command", "{}", null],
    ["engine", asking({ do: "find", words: "orders" }), null],
    ["engine", asking({ do: "read", call: "UpdateProduct" }), null],
    ["engine", calling("ListOrders"), null],
    ["engine", calling("ValidateOrder"), null],
    ["engine", calling("GetOrder", "ListOrders", "ValidateOrder"), null],
    ["StartWorkflow", "{}", null],
    ["engine", null, null],
  ];
  for (const [tool, input, acts] of rows) {
    const label = wordsOfCall(tool, input);
    const said = `${tool} ${input}`;
    assert.equal("acts" in label, acts !== null, said);
    assert.equal(label.acts ?? null, acts, said);
  }
});

test("CPNL-0141 a finished step says as which version it is live, or that nothing went live", () => {
  const before = "The step before was red, and nothing of it went live.";
  for (const [result, says] of [
    ["The step is live as version 7.", "Live as version 7"],
    [
      "The step is live as version 1204. It took a while.",
      "Live as version 1204",
    ],
    [
      "The check of the types is red, and nothing went live.",
      "The check found mistakes, and nothing went live",
    ],
    ["Nothing went live with this call", "Nothing new to put live"],
    [
      "Nothing went live with this call: no file changed.",
      "Nothing new to put live",
    ],
  ] as const)
    for (const text of [result, `${result}\nMore.`, `${before}\n${result}`])
      assert.equal(wordsOfFinishedStep(text), says, text);

  for (const text of [
    before,
    "The step before is live as version 6.",
    "",
    `${before}\n${before}\nThe step is live as version 7.`,
    "It says: The step is live as version 7.",
  ])
    assert.equal(wordsOfFinishedStep(text), null, text);
});
