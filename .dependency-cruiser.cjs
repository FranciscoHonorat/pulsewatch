/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    forbidden: [
        {
            name: 'no-circular-dependencies',
            severity: 'error',
            comment: 'Circular dependencies cause partial module initialization and tight coupling',
            from: {},
            to: { circular: true},
        },
        {
        name: 'closed-layer-domain-purity',
        severity: 'error',
        comment: 'Domain is a closed inner layer and must not import outer layers or Node I/O modules.',
        from: { path: '^src/modules/[^/]+/domain' },
        to: {
            path: [
            '^src/modules/[^/]+/(application|infrastructure|presentation)',
            '^src/bootstrap',
            '^src/shared',
            '^(node:)?(fs|http|https|net|dgram|child_process)',
        ],
        },
        },
        {
        name: 'closed-layer-application-isolation',
        severity: 'error',
        comment: 'Application can only depend on Domain and the open Shared kernel.',
        from: { path: '^src/modules/[^/]+/application' },
        to: {
            path: [
            '^src/modules/[^/]+/(infrastructure|presentation)',
            '^src/bootstrap',
            ],
        },
        },
        {
        name: 'closed-layer-presentation-boundary',
        severity: 'error',
        comment: 'Presentation must go through Application use cases and never access Infrastructure directly.',
        from: { path: '^src/modules/[^/]+/presentation' },
        to: {
            path: [
            '^src/modules/[^/]+/infrastructure',
            '^src/bootstrap',
            ],
        },
        },
        {
        name: 'closed-layer-infrastructure-boundary',
        severity: 'error',
        comment: 'Infrastructure adapters must not depend on Presentation or Bootstrap.',
        from: { path: '^src/modules/[^/]+/infrastructure' },
        to: {
            path: [
            '^src/modules/[^/]+/presentation',
            '^src/bootstrap',
            ],
        },
        },
    ],
    options: {
        doNotFollow: { path: 'node_modules' },
        tsPreCompilationDeps: true,
        tsConfig: { fileName: 'tsconfig.json' },
    },
}