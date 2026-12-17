/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular-dependencies",
      severity: "error",
      comment: "Circular dependencies cause partial module initialization and tight coupling.",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-io-in-pure-modules",
      severity: "error",
      comment: "Pure core modules must stay free of Node I/O and runtime/transport adapters.",
      from: {
        path: "^src/(status|queue|type-guards)\\.ts$|^src/domain/",
      },
      to: {
        path: [
          "^(node:)?(fs|http|https|net|dgram|child_process)",
          "^src/(server|store|prober|index)\\.ts$",
        ],
      },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
  },
};
