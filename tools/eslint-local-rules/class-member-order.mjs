/**
 * Enforces the project's class member ordering convention, documented in
 * AGENTS.md under "Class Member Ordering".
 *
 * The convention is semantic rather than purely syntactic, which is why the
 * built-in `@typescript-eslint/member-ordering` cannot express it: Angular
 * signal APIs (`input()`, `output()`, `signal()`, `computed()`, …) all parse
 * as plain class fields, and pages intentionally interleave private setup
 * methods between the lifecycle hooks and the public template handlers.
 *
 * This rule therefore classifies members by what they *are* in Angular terms:
 *
 * Fields are classified by their initializer:
 *   0.  action type marker         NGXS actions lead with their
 *                                  `static readonly type = '...'`
 *   1.  injected dependencies      `inject(...)`
 *   2.  private state              private fields that match no other group
 *                                  (`ngUnsubscribe`, modal handles, counters)
 *   3.  inputs & data              `input()`, `model()`, `viewChild()`,
 *                                  `contentChild()` (incl. `.required`),
 *                                  `this.store.select(...)`, `toSignal(...)`,
 *                                  and fields without an initializer
 *   4.  outputs                    `output()`
 *   5.  signals                    `signal()`, `form(...)`, and state delegated
 *                                  from another instance (`this.someService.x`,
 *                                  `this.someSignal.asReadonly()`)
 *   6.  computeds                  `computed()`
 *   7.  constants & re-exports     everything else public: enum aliases
 *                                  (`readonly SortableColumn = SortableColumn`),
 *                                  view-mode constants, bound service methods,
 *                                  getters, and public literals
 *   8.  constructor
 *
 * Methods are classified by name and visibility:
 *   9.  lifecycle hooks            `ngOnInit`, `ngOnDestroy`
 *   10. `setInputs`                the ModalForm inputs override
 *   11. private methods            in components/pages only: placed *before*
 *                                  the public template handlers (the pattern
 *                                  established by the series/volumes pages)
 *   12. public methods             template event handlers and public API
 *   13. private methods            in services/states/repositories/models:
 *                                  placed *after* the public API
 *   14. static members             always last (factories, validators)
 *
 * Whether a class follows the component shape (11 before 12) or the service
 * shape (12 before 13) is decided by its decorators: `@Component` and
 * `@Directive` classes use the component shape, everything else the service
 * shape. Members of a group may appear in any order and with any visibility
 * mix, since field initializers sometimes require a specific declaration
 * order (e.g. `toSignal(this.some$)` after `some$`, or a private signal
 * before the `form()` definition that references it).
 */

/** Member group ranks, in expected declaration order. */
const RANK = {
  ACTION_TYPE_MARKER: 0,
  INJECTED_DEPENDENCIES: 1,
  PRIVATE_STATE: 2,
  INPUTS_AND_DATA: 3,
  OUTPUTS: 4,
  SIGNALS: 5,
  COMPUTEDS: 6,
  CONSTANTS_AND_REEXPORTS: 7,
  CONSTRUCTOR: 8,
  LIFECYCLE_HOOKS: 9,
  SET_INPUTS: 10,
  PRIVATE_METHODS_BEFORE_PUBLIC: 11,
  PUBLIC_METHODS: 12,
  PRIVATE_METHODS_AFTER_PUBLIC: 13,
  STATICS: 14,
};

const GROUP_LABELS = {
  [RANK.ACTION_TYPE_MARKER]: 'the action type marker',
  [RANK.INJECTED_DEPENDENCIES]: 'injected dependencies',
  [RANK.PRIVATE_STATE]: 'private state',
  [RANK.INPUTS_AND_DATA]: 'inputs, queries and store data',
  [RANK.OUTPUTS]: 'outputs',
  [RANK.SIGNALS]: 'signals',
  [RANK.COMPUTEDS]: 'computeds',
  [RANK.CONSTANTS_AND_REEXPORTS]: 'template constants and re-exports',
  [RANK.CONSTRUCTOR]: 'the constructor',
  [RANK.LIFECYCLE_HOOKS]: 'lifecycle hooks',
  [RANK.SET_INPUTS]: 'setInputs',
  [RANK.PRIVATE_METHODS_BEFORE_PUBLIC]: 'private methods',
  [RANK.PUBLIC_METHODS]: 'public methods',
  [RANK.PRIVATE_METHODS_AFTER_PUBLIC]: 'private methods',
  [RANK.STATICS]: 'static members',
};

const PROPERTY_NODE_TYPES = new Set([
  'PropertyDefinition',
  'TSPropertyDefinition',
  'TSAbstractPropertyDefinition',
]);

const METHOD_NODE_TYPES = new Set([
  'MethodDefinition',
  'TSMethodDefinition',
  'TSAbstractMethodDefinition',
]);

const INPUT_APIS = new Set(['input', 'model', 'viewChild', 'contentChild']);
const SIGNAL_APIS = new Set(['signal', 'form']);

/**
 * Resolves a call's callee to its root identifier and final property, so
 * `input.required<T>()` resolves to root `input` (not `required`) and
 * `this.store.select(...)` is recognised as starting from `this`.
 */
function calleeInfo(callee) {
  if (callee.type === 'Identifier') {
    return { root: callee.name, property: null, startsWithThis: false };
  }

  if (callee.type === 'MemberExpression' && !callee.computed) {
    let object = callee.object;

    while (object.type === 'MemberExpression' && !object.computed) {
      object = object.object;
    }

    const startsWithThis = object.type === 'ThisExpression';

    return {
      root: startsWithThis || object.type !== 'Identifier' ? null : object.name,
      property: callee.property.name,
      startsWithThis,
    };
  }

  return { root: null, property: null, startsWithThis: false };
}

function isPrivate(member) {
  return member.accessibility === 'private';
}

function memberName(member) {
  const key = member.key;

  if (!key) {
    return '<anonymous>';
  }

  return key.type === 'Literal' ? String(key.value) : key.name;
}

/** Classifies a class field by its initializer (or lack thereof). */
function classifyField(member, isComponent) {
  if (member.static) {
    // NGXS action classes lead with their `static readonly type` marker.
    return memberName(member) === 'type' ? RANK.ACTION_TYPE_MARKER : RANK.STATICS;
  }

  const init = member.value;

  if (!init) {
    // `abstract` declarations and fields assigned in the constructor.
    return isPrivate(member) ? RANK.PRIVATE_STATE : RANK.INPUTS_AND_DATA;
  }

  if (init.type === 'CallExpression') {
    const { root, property, startsWithThis } = calleeInfo(init.callee);

    if (root === 'inject') {
      return RANK.INJECTED_DEPENDENCIES;
    }

    if (root !== null && (INPUT_APIS.has(root) || root === 'toSignal')) {
      return RANK.INPUTS_AND_DATA;
    }

    if (root === 'output') {
      return RANK.OUTPUTS;
    }

    if (root !== null && SIGNAL_APIS.has(root)) {
      return RANK.SIGNALS;
    }

    if (root === 'computed') {
      return RANK.COMPUTEDS;
    }

    if (startsWithThis) {
      // Bound service methods exposed to the template are part of the
      // constants/re-exports group: `this.dataService.updateSort.bind(...)`.
      if (property === 'bind') {
        return RANK.CONSTANTS_AND_REEXPORTS;
      }

      // Store selectors are data, like inputs: `this.store.select(...)`.
      if (property === 'select') {
        return RANK.INPUTS_AND_DATA;
      }

      // State delegated from an injected service or a backing signal:
      // `this.dataService.sortDirections`, `this.kindSignal.asReadonly()`.
      return RANK.SIGNALS;
    }

    return RANK.CONSTANTS_AND_REEXPORTS;
  }

  if (init.type === 'MemberExpression') {
    // Enum re-exports (`SortableColumn`), view-mode constants
    // (`VolumeViewMode.COLLECTED`) vs. delegated state (`this.modals.kind`).
    let object = init;

    while (object.type === 'MemberExpression') {
      object = object.object;
    }

    return object.type === 'ThisExpression' ? RANK.SIGNALS : RANK.CONSTANTS_AND_REEXPORTS;
  }

  if (
    init.type === 'ArrowFunctionExpression' ||
    init.type === 'FunctionExpression' ||
    init.type === 'TSFunctionExpression'
  ) {
    // Class-property functions behave like methods.
    return isPrivate(member)
      ? isComponent
        ? RANK.PRIVATE_METHODS_BEFORE_PUBLIC
        : RANK.PRIVATE_METHODS_AFTER_PUBLIC
      : RANK.PUBLIC_METHODS;
  }

  // Literals, `new Subject()`, `new Map()`, identifiers, …
  return isPrivate(member) ? RANK.PRIVATE_STATE : RANK.CONSTANTS_AND_REEXPORTS;
}

/** Classifies a class method by kind, name and visibility. */
function classifyMethod(member, isComponent) {
  if (member.static) {
    return RANK.STATICS;
  }

  if (member.kind === 'get' || member.kind === 'set') {
    // Getters are read in templates like constants (e.g. `appTitle`).
    return RANK.CONSTANTS_AND_REEXPORTS;
  }

  if (member.kind === 'constructor') {
    return RANK.CONSTRUCTOR;
  }

  const name = memberName(member);

  if (/^ngOn(Init|Destroy)$/.test(name)) {
    return RANK.LIFECYCLE_HOOKS;
  }

  if (name === 'setInputs') {
    return RANK.SET_INPUTS;
  }

  if (isPrivate(member) || member.accessibility === 'protected') {
    // `protected` members are treated as private here because the convention
    // only distinguishes "not part of the public template/handler surface".
    return isComponent ? RANK.PRIVATE_METHODS_BEFORE_PUBLIC : RANK.PRIVATE_METHODS_AFTER_PUBLIC;
  }

  return RANK.PUBLIC_METHODS;
}

/** A class is a "component" when it carries a @Component or @Directive decorator. */
function isComponentClass(node) {
  return (node.decorators ?? []).some((decorator) => {
    const expression = decorator.expression;
    const target = expression.type === 'CallExpression' ? expression.callee : expression;

    return (
      (target.type === 'Identifier' && /^(Component|Directive)$/.test(target.name)) ||
      (target.type === 'MemberExpression' &&
        target.property.type === 'Identifier' &&
        /^(Component|Directive)$/.test(target.property.name))
    );
  });
}

const classMemberOrder = {
  meta: {
    type: 'layout',
    docs: {
      description:
        'Enforce the project class member ordering convention (see AGENTS.md, "Class Member Ordering")',
    },
    fixable: null,
    schema: [],
    messages: {
      outOfOrder:
        "Member '{{name}}' ({{actualGroup}}) is out of order: {{actualGroup}} members must be declared before '{{beforeName}}' ({{beforeGroup}}). See AGENTS.md, 'Class Member Ordering'.",
    },
  },

  create(context) {
    function checkClass(node) {
      const component = isComponentClass(node);
      let previous = null;

      for (const member of node.body.body) {
        let rank;

        if (PROPERTY_NODE_TYPES.has(member.type)) {
          rank = classifyField(member, component);
        } else if (METHOD_NODE_TYPES.has(member.type)) {
          rank = classifyMethod(member, component);
        } else {
          // Static blocks and anything exotic: unconstrained.
          continue;
        }

        if (previous && rank < previous.rank) {
          context.report({
            node: member,
            messageId: 'outOfOrder',
            data: {
              name: memberName(member),
              actualGroup: GROUP_LABELS[rank],
              beforeName: previous.name,
              beforeGroup: GROUP_LABELS[previous.rank],
            },
          });
        }

        if (!previous || rank > previous.rank) {
          previous = { rank, name: memberName(member) };
        }
      }
    }

    return {
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
    };
  },
};

export default classMemberOrder;
