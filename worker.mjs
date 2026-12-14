var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/zod/v3/external.js
var external_exports = {};
__export(external_exports, {
  BRAND: () => BRAND,
  DIRTY: () => DIRTY,
  EMPTY_PATH: () => EMPTY_PATH,
  INVALID: () => INVALID,
  NEVER: () => NEVER,
  OK: () => OK,
  ParseStatus: () => ParseStatus,
  Schema: () => ZodType,
  ZodAny: () => ZodAny,
  ZodArray: () => ZodArray,
  ZodBigInt: () => ZodBigInt,
  ZodBoolean: () => ZodBoolean,
  ZodBranded: () => ZodBranded,
  ZodCatch: () => ZodCatch,
  ZodDate: () => ZodDate,
  ZodDefault: () => ZodDefault,
  ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
  ZodEffects: () => ZodEffects,
  ZodEnum: () => ZodEnum,
  ZodError: () => ZodError,
  ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
  ZodFunction: () => ZodFunction,
  ZodIntersection: () => ZodIntersection,
  ZodIssueCode: () => ZodIssueCode,
  ZodLazy: () => ZodLazy,
  ZodLiteral: () => ZodLiteral,
  ZodMap: () => ZodMap,
  ZodNaN: () => ZodNaN,
  ZodNativeEnum: () => ZodNativeEnum,
  ZodNever: () => ZodNever,
  ZodNull: () => ZodNull,
  ZodNullable: () => ZodNullable,
  ZodNumber: () => ZodNumber,
  ZodObject: () => ZodObject,
  ZodOptional: () => ZodOptional,
  ZodParsedType: () => ZodParsedType,
  ZodPipeline: () => ZodPipeline,
  ZodPromise: () => ZodPromise,
  ZodReadonly: () => ZodReadonly,
  ZodRecord: () => ZodRecord,
  ZodSchema: () => ZodType,
  ZodSet: () => ZodSet,
  ZodString: () => ZodString,
  ZodSymbol: () => ZodSymbol,
  ZodTransformer: () => ZodEffects,
  ZodTuple: () => ZodTuple,
  ZodType: () => ZodType,
  ZodUndefined: () => ZodUndefined,
  ZodUnion: () => ZodUnion,
  ZodUnknown: () => ZodUnknown,
  ZodVoid: () => ZodVoid,
  addIssueToContext: () => addIssueToContext,
  any: () => anyType,
  array: () => arrayType,
  bigint: () => bigIntType,
  boolean: () => booleanType,
  coerce: () => coerce,
  custom: () => custom,
  date: () => dateType,
  datetimeRegex: () => datetimeRegex,
  defaultErrorMap: () => en_default,
  discriminatedUnion: () => discriminatedUnionType,
  effect: () => effectsType,
  enum: () => enumType,
  function: () => functionType,
  getErrorMap: () => getErrorMap,
  getParsedType: () => getParsedType,
  instanceof: () => instanceOfType,
  intersection: () => intersectionType,
  isAborted: () => isAborted,
  isAsync: () => isAsync,
  isDirty: () => isDirty,
  isValid: () => isValid,
  late: () => late,
  lazy: () => lazyType,
  literal: () => literalType,
  makeIssue: () => makeIssue,
  map: () => mapType,
  nan: () => nanType,
  nativeEnum: () => nativeEnumType,
  never: () => neverType,
  null: () => nullType,
  nullable: () => nullableType,
  number: () => numberType,
  object: () => objectType,
  objectUtil: () => objectUtil,
  oboolean: () => oboolean,
  onumber: () => onumber,
  optional: () => optionalType,
  ostring: () => ostring,
  pipeline: () => pipelineType,
  preprocess: () => preprocessType,
  promise: () => promiseType,
  quotelessJson: () => quotelessJson,
  record: () => recordType,
  set: () => setType,
  setErrorMap: () => setErrorMap,
  strictObject: () => strictObjectType,
  string: () => stringType,
  symbol: () => symbolType,
  transformer: () => effectsType,
  tuple: () => tupleType,
  undefined: () => undefinedType,
  union: () => unionType,
  unknown: () => unknownType,
  util: () => util,
  void: () => voidType
});

// node_modules/zod/v3/helpers/util.js
var util;
(function(util2) {
  util2.assertEqual = (_) => {
  };
  function assertIs(_arg) {
  }
  util2.assertIs = assertIs;
  function assertNever(_x) {
    throw new Error();
  }
  util2.assertNever = assertNever;
  util2.arrayToEnum = (items) => {
    const obj = {};
    for (const item of items) {
      obj[item] = item;
    }
    return obj;
  };
  util2.getValidEnumValues = (obj) => {
    const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
    const filtered = {};
    for (const k of validKeys) {
      filtered[k] = obj[k];
    }
    return util2.objectValues(filtered);
  };
  util2.objectValues = (obj) => {
    return util2.objectKeys(obj).map(function(e) {
      return obj[e];
    });
  };
  util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object) => {
    const keys = [];
    for (const key in object) {
      if (Object.prototype.hasOwnProperty.call(object, key)) {
        keys.push(key);
      }
    }
    return keys;
  };
  util2.find = (arr, checker) => {
    for (const item of arr) {
      if (checker(item))
        return item;
    }
    return void 0;
  };
  util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
  function joinValues(array, separator = " | ") {
    return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
  }
  util2.joinValues = joinValues;
  util2.jsonStringifyReplacer = (_, value) => {
    if (typeof value === "bigint") {
      return value.toString();
    }
    return value;
  };
})(util || (util = {}));
var objectUtil;
(function(objectUtil2) {
  objectUtil2.mergeShapes = (first, second) => {
    return {
      ...first,
      ...second
      // second overwrites first
    };
  };
})(objectUtil || (objectUtil = {}));
var ZodParsedType = util.arrayToEnum([
  "string",
  "nan",
  "number",
  "integer",
  "float",
  "boolean",
  "date",
  "bigint",
  "symbol",
  "function",
  "undefined",
  "null",
  "array",
  "object",
  "unknown",
  "promise",
  "void",
  "never",
  "map",
  "set"
]);
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return ZodParsedType.undefined;
    case "string":
      return ZodParsedType.string;
    case "number":
      return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
    case "boolean":
      return ZodParsedType.boolean;
    case "function":
      return ZodParsedType.function;
    case "bigint":
      return ZodParsedType.bigint;
    case "symbol":
      return ZodParsedType.symbol;
    case "object":
      if (Array.isArray(data)) {
        return ZodParsedType.array;
      }
      if (data === null) {
        return ZodParsedType.null;
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return ZodParsedType.promise;
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return ZodParsedType.map;
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return ZodParsedType.set;
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return ZodParsedType.date;
      }
      return ZodParsedType.object;
    default:
      return ZodParsedType.unknown;
  }
};

// node_modules/zod/v3/ZodError.js
var ZodIssueCode = util.arrayToEnum([
  "invalid_type",
  "invalid_literal",
  "custom",
  "invalid_union",
  "invalid_union_discriminator",
  "invalid_enum_value",
  "unrecognized_keys",
  "invalid_arguments",
  "invalid_return_type",
  "invalid_date",
  "invalid_string",
  "too_small",
  "too_big",
  "invalid_intersection_types",
  "not_multiple_of",
  "not_finite"
]);
var quotelessJson = (obj) => {
  const json = JSON.stringify(obj, null, 2);
  return json.replace(/"([^"]+)":/g, "$1:");
};
var ZodError = class _ZodError extends Error {
  get errors() {
    return this.issues;
  }
  constructor(issues) {
    super();
    this.issues = [];
    this.addIssue = (sub) => {
      this.issues = [...this.issues, sub];
    };
    this.addIssues = (subs = []) => {
      this.issues = [...this.issues, ...subs];
    };
    const actualProto = new.target.prototype;
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(this, actualProto);
    } else {
      this.__proto__ = actualProto;
    }
    this.name = "ZodError";
    this.issues = issues;
  }
  format(_mapper) {
    const mapper = _mapper || function(issue) {
      return issue.message;
    };
    const fieldErrors = { _errors: [] };
    const processError = (error) => {
      for (const issue of error.issues) {
        if (issue.code === "invalid_union") {
          issue.unionErrors.map(processError);
        } else if (issue.code === "invalid_return_type") {
          processError(issue.returnTypeError);
        } else if (issue.code === "invalid_arguments") {
          processError(issue.argumentsError);
        } else if (issue.path.length === 0) {
          fieldErrors._errors.push(mapper(issue));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < issue.path.length) {
            const el = issue.path[i];
            const terminal = i === issue.path.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    };
    processError(this);
    return fieldErrors;
  }
  static assert(value) {
    if (!(value instanceof _ZodError)) {
      throw new Error(`Not a ZodError: ${value}`);
    }
  }
  toString() {
    return this.message;
  }
  get message() {
    return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
  }
  get isEmpty() {
    return this.issues.length === 0;
  }
  flatten(mapper = (issue) => issue.message) {
    const fieldErrors = {};
    const formErrors = [];
    for (const sub of this.issues) {
      if (sub.path.length > 0) {
        const firstEl = sub.path[0];
        fieldErrors[firstEl] = fieldErrors[firstEl] || [];
        fieldErrors[firstEl].push(mapper(sub));
      } else {
        formErrors.push(mapper(sub));
      }
    }
    return { formErrors, fieldErrors };
  }
  get formErrors() {
    return this.flatten();
  }
};
ZodError.create = (issues) => {
  const error = new ZodError(issues);
  return error;
};

// node_modules/zod/v3/locales/en.js
var errorMap = (issue, _ctx) => {
  let message;
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined) {
        message = "Required";
      } else {
        message = `Expected ${issue.expected}, received ${issue.received}`;
      }
      break;
    case ZodIssueCode.invalid_literal:
      message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
      break;
    case ZodIssueCode.unrecognized_keys:
      message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
      break;
    case ZodIssueCode.invalid_union:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_union_discriminator:
      message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
      break;
    case ZodIssueCode.invalid_enum_value:
      message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
      break;
    case ZodIssueCode.invalid_arguments:
      message = `Invalid function arguments`;
      break;
    case ZodIssueCode.invalid_return_type:
      message = `Invalid function return type`;
      break;
    case ZodIssueCode.invalid_date:
      message = `Invalid date`;
      break;
    case ZodIssueCode.invalid_string:
      if (typeof issue.validation === "object") {
        if ("includes" in issue.validation) {
          message = `Invalid input: must include "${issue.validation.includes}"`;
          if (typeof issue.validation.position === "number") {
            message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
          }
        } else if ("startsWith" in issue.validation) {
          message = `Invalid input: must start with "${issue.validation.startsWith}"`;
        } else if ("endsWith" in issue.validation) {
          message = `Invalid input: must end with "${issue.validation.endsWith}"`;
        } else {
          util.assertNever(issue.validation);
        }
      } else if (issue.validation !== "regex") {
        message = `Invalid ${issue.validation}`;
      } else {
        message = "Invalid";
      }
      break;
    case ZodIssueCode.too_small:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "bigint")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.too_big:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "bigint")
        message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.custom:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_intersection_types:
      message = `Intersection results could not be merged`;
      break;
    case ZodIssueCode.not_multiple_of:
      message = `Number must be a multiple of ${issue.multipleOf}`;
      break;
    case ZodIssueCode.not_finite:
      message = "Number must be finite";
      break;
    default:
      message = _ctx.defaultError;
      util.assertNever(issue);
  }
  return { message };
};
var en_default = errorMap;

// node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function setErrorMap(map) {
  overrideErrorMap = map;
}
function getErrorMap() {
  return overrideErrorMap;
}

// node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = (params) => {
  const { data, path, errorMaps, issueData } = params;
  const fullPath = [...path, ...issueData.path || []];
  const fullIssue = {
    ...issueData,
    path: fullPath
  };
  if (issueData.message !== void 0) {
    return {
      ...issueData,
      path: fullPath,
      message: issueData.message
    };
  }
  let errorMessage = "";
  const maps = errorMaps.filter((m) => !!m).slice().reverse();
  for (const map of maps) {
    errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
  }
  return {
    ...issueData,
    path: fullPath,
    message: errorMessage
  };
};
var EMPTY_PATH = [];
function addIssueToContext(ctx, issueData) {
  const overrideMap = getErrorMap();
  const issue = makeIssue({
    issueData,
    data: ctx.data,
    path: ctx.path,
    errorMaps: [
      ctx.common.contextualErrorMap,
      // contextual error map is first priority
      ctx.schemaErrorMap,
      // then schema-bound map if available
      overrideMap,
      // then global override map
      overrideMap === en_default ? void 0 : en_default
      // then global default map
    ].filter((x) => !!x)
  });
  ctx.common.issues.push(issue);
}
var ParseStatus = class _ParseStatus {
  constructor() {
    this.value = "valid";
  }
  dirty() {
    if (this.value === "valid")
      this.value = "dirty";
  }
  abort() {
    if (this.value !== "aborted")
      this.value = "aborted";
  }
  static mergeArray(status, results) {
    const arrayValue = [];
    for (const s of results) {
      if (s.status === "aborted")
        return INVALID;
      if (s.status === "dirty")
        status.dirty();
      arrayValue.push(s.value);
    }
    return { status: status.value, value: arrayValue };
  }
  static async mergeObjectAsync(status, pairs) {
    const syncPairs = [];
    for (const pair of pairs) {
      const key = await pair.key;
      const value = await pair.value;
      syncPairs.push({
        key,
        value
      });
    }
    return _ParseStatus.mergeObjectSync(status, syncPairs);
  }
  static mergeObjectSync(status, pairs) {
    const finalObject = {};
    for (const pair of pairs) {
      const { key, value } = pair;
      if (key.status === "aborted")
        return INVALID;
      if (value.status === "aborted")
        return INVALID;
      if (key.status === "dirty")
        status.dirty();
      if (value.status === "dirty")
        status.dirty();
      if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
        finalObject[key.value] = value.value;
      }
    }
    return { status: status.value, value: finalObject };
  }
};
var INVALID = Object.freeze({
  status: "aborted"
});
var DIRTY = (value) => ({ status: "dirty", value });
var OK = (value) => ({ status: "valid", value });
var isAborted = (x) => x.status === "aborted";
var isDirty = (x) => x.status === "dirty";
var isValid = (x) => x.status === "valid";
var isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

// node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil2) {
  errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
  errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// node_modules/zod/v3/types.js
var ParseInputLazyPath = class {
  constructor(parent, value, path, key) {
    this._cachedPath = [];
    this.parent = parent;
    this.data = value;
    this._path = path;
    this._key = key;
  }
  get path() {
    if (!this._cachedPath.length) {
      if (Array.isArray(this._key)) {
        this._cachedPath.push(...this._path, ...this._key);
      } else {
        this._cachedPath.push(...this._path, this._key);
      }
    }
    return this._cachedPath;
  }
};
var handleResult = (ctx, result) => {
  if (isValid(result)) {
    return { success: true, data: result.value };
  } else {
    if (!ctx.common.issues.length) {
      throw new Error("Validation failed but no issues detected.");
    }
    return {
      success: false,
      get error() {
        if (this._error)
          return this._error;
        const error = new ZodError(ctx.common.issues);
        this._error = error;
        return this._error;
      }
    };
  }
};
function processCreateParams(params) {
  if (!params)
    return {};
  const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
  if (errorMap2 && (invalid_type_error || required_error)) {
    throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  }
  if (errorMap2)
    return { errorMap: errorMap2, description };
  const customMap = (iss, ctx) => {
    const { message } = params;
    if (iss.code === "invalid_enum_value") {
      return { message: message ?? ctx.defaultError };
    }
    if (typeof ctx.data === "undefined") {
      return { message: message ?? required_error ?? ctx.defaultError };
    }
    if (iss.code !== "invalid_type")
      return { message: ctx.defaultError };
    return { message: message ?? invalid_type_error ?? ctx.defaultError };
  };
  return { errorMap: customMap, description };
}
var ZodType = class {
  get description() {
    return this._def.description;
  }
  _getType(input) {
    return getParsedType(input.data);
  }
  _getOrReturnCtx(input, ctx) {
    return ctx || {
      common: input.parent.common,
      data: input.data,
      parsedType: getParsedType(input.data),
      schemaErrorMap: this._def.errorMap,
      path: input.path,
      parent: input.parent
    };
  }
  _processInputParams(input) {
    return {
      status: new ParseStatus(),
      ctx: {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      }
    };
  }
  _parseSync(input) {
    const result = this._parse(input);
    if (isAsync(result)) {
      throw new Error("Synchronous parse encountered promise.");
    }
    return result;
  }
  _parseAsync(input) {
    const result = this._parse(input);
    return Promise.resolve(result);
  }
  parse(data, params) {
    const result = this.safeParse(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  safeParse(data, params) {
    const ctx = {
      common: {
        issues: [],
        async: params?.async ?? false,
        contextualErrorMap: params?.errorMap
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const result = this._parseSync({ data, path: ctx.path, parent: ctx });
    return handleResult(ctx, result);
  }
  "~validate"(data) {
    const ctx = {
      common: {
        issues: [],
        async: !!this["~standard"].async
      },
      path: [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    if (!this["~standard"].async) {
      try {
        const result = this._parseSync({ data, path: [], parent: ctx });
        return isValid(result) ? {
          value: result.value
        } : {
          issues: ctx.common.issues
        };
      } catch (err) {
        if (err?.message?.toLowerCase()?.includes("encountered")) {
          this["~standard"].async = true;
        }
        ctx.common = {
          issues: [],
          async: true
        };
      }
    }
    return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
      value: result.value
    } : {
      issues: ctx.common.issues
    });
  }
  async parseAsync(data, params) {
    const result = await this.safeParseAsync(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  async safeParseAsync(data, params) {
    const ctx = {
      common: {
        issues: [],
        contextualErrorMap: params?.errorMap,
        async: true
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
    const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
    return handleResult(ctx, result);
  }
  refine(check, message) {
    const getIssueProperties = (val) => {
      if (typeof message === "string" || typeof message === "undefined") {
        return { message };
      } else if (typeof message === "function") {
        return message(val);
      } else {
        return message;
      }
    };
    return this._refinement((val, ctx) => {
      const result = check(val);
      const setError = () => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      });
      if (typeof Promise !== "undefined" && result instanceof Promise) {
        return result.then((data) => {
          if (!data) {
            setError();
            return false;
          } else {
            return true;
          }
        });
      }
      if (!result) {
        setError();
        return false;
      } else {
        return true;
      }
    });
  }
  refinement(check, refinementData) {
    return this._refinement((val, ctx) => {
      if (!check(val)) {
        ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
        return false;
      } else {
        return true;
      }
    });
  }
  _refinement(refinement) {
    return new ZodEffects({
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "refinement", refinement }
    });
  }
  superRefine(refinement) {
    return this._refinement(refinement);
  }
  constructor(def) {
    this.spa = this.safeParseAsync;
    this._def = def;
    this.parse = this.parse.bind(this);
    this.safeParse = this.safeParse.bind(this);
    this.parseAsync = this.parseAsync.bind(this);
    this.safeParseAsync = this.safeParseAsync.bind(this);
    this.spa = this.spa.bind(this);
    this.refine = this.refine.bind(this);
    this.refinement = this.refinement.bind(this);
    this.superRefine = this.superRefine.bind(this);
    this.optional = this.optional.bind(this);
    this.nullable = this.nullable.bind(this);
    this.nullish = this.nullish.bind(this);
    this.array = this.array.bind(this);
    this.promise = this.promise.bind(this);
    this.or = this.or.bind(this);
    this.and = this.and.bind(this);
    this.transform = this.transform.bind(this);
    this.brand = this.brand.bind(this);
    this.default = this.default.bind(this);
    this.catch = this.catch.bind(this);
    this.describe = this.describe.bind(this);
    this.pipe = this.pipe.bind(this);
    this.readonly = this.readonly.bind(this);
    this.isNullable = this.isNullable.bind(this);
    this.isOptional = this.isOptional.bind(this);
    this["~standard"] = {
      version: 1,
      vendor: "zod",
      validate: (data) => this["~validate"](data)
    };
  }
  optional() {
    return ZodOptional.create(this, this._def);
  }
  nullable() {
    return ZodNullable.create(this, this._def);
  }
  nullish() {
    return this.nullable().optional();
  }
  array() {
    return ZodArray.create(this);
  }
  promise() {
    return ZodPromise.create(this, this._def);
  }
  or(option) {
    return ZodUnion.create([this, option], this._def);
  }
  and(incoming) {
    return ZodIntersection.create(this, incoming, this._def);
  }
  transform(transform) {
    return new ZodEffects({
      ...processCreateParams(this._def),
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "transform", transform }
    });
  }
  default(def) {
    const defaultValueFunc = typeof def === "function" ? def : () => def;
    return new ZodDefault({
      ...processCreateParams(this._def),
      innerType: this,
      defaultValue: defaultValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodDefault
    });
  }
  brand() {
    return new ZodBranded({
      typeName: ZodFirstPartyTypeKind.ZodBranded,
      type: this,
      ...processCreateParams(this._def)
    });
  }
  catch(def) {
    const catchValueFunc = typeof def === "function" ? def : () => def;
    return new ZodCatch({
      ...processCreateParams(this._def),
      innerType: this,
      catchValue: catchValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodCatch
    });
  }
  describe(description) {
    const This = this.constructor;
    return new This({
      ...this._def,
      description
    });
  }
  pipe(target) {
    return ZodPipeline.create(this, target);
  }
  readonly() {
    return ZodReadonly.create(this);
  }
  isOptional() {
    return this.safeParse(void 0).success;
  }
  isNullable() {
    return this.safeParse(null).success;
  }
};
var cuidRegex = /^c[^\s-]{8,}$/i;
var cuid2Regex = /^[0-9a-z]+$/;
var ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
var uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
var nanoidRegex = /^[a-z0-9_-]{21}$/i;
var jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
var durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
var emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
var _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
var emojiRegex;
var ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
var ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
var ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
var base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
var dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
var dateRegex = new RegExp(`^${dateRegexSource}$`);
function timeRegexSource(args) {
  let secondsRegexSource = `[0-5]\\d`;
  if (args.precision) {
    secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
  } else if (args.precision == null) {
    secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
  }
  const secondsQuantifier = args.precision ? "+" : "?";
  return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
}
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
  const opts = [];
  opts.push(args.local ? `Z?` : `Z`);
  if (args.offset)
    opts.push(`([+-]\\d{2}:?\\d{2})`);
  regex = `${regex}(${opts.join("|")})`;
  return new RegExp(`^${regex}$`);
}
function isValidIP(ip, version) {
  if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
    return true;
  }
  return false;
}
function isValidJWT(jwt, alg) {
  if (!jwtRegex.test(jwt))
    return false;
  try {
    const [header] = jwt.split(".");
    if (!header)
      return false;
    const base642 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
    const decoded = JSON.parse(atob(base642));
    if (typeof decoded !== "object" || decoded === null)
      return false;
    if ("typ" in decoded && decoded?.typ !== "JWT")
      return false;
    if (!decoded.alg)
      return false;
    if (alg && decoded.alg !== alg)
      return false;
    return true;
  } catch {
    return false;
  }
}
function isValidCidr(ip, version) {
  if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
    return true;
  }
  return false;
}
var ZodString = class _ZodString extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = String(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.string) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.string,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.length < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.length > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "length") {
        const tooBig = input.data.length > check.value;
        const tooSmall = input.data.length < check.value;
        if (tooBig || tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          if (tooBig) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          } else if (tooSmall) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          }
          status.dirty();
        }
      } else if (check.kind === "email") {
        if (!emailRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "email",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "emoji") {
        if (!emojiRegex) {
          emojiRegex = new RegExp(_emojiRegex, "u");
        }
        if (!emojiRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "emoji",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "uuid") {
        if (!uuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "uuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "nanoid") {
        if (!nanoidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "nanoid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid") {
        if (!cuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid2") {
        if (!cuid2Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid2",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ulid") {
        if (!ulidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ulid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "url") {
        try {
          new URL(input.data);
        } catch {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "regex") {
        check.regex.lastIndex = 0;
        const testResult = check.regex.test(input.data);
        if (!testResult) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "regex",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "trim") {
        input.data = input.data.trim();
      } else if (check.kind === "includes") {
        if (!input.data.includes(check.value, check.position)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { includes: check.value, position: check.position },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "toLowerCase") {
        input.data = input.data.toLowerCase();
      } else if (check.kind === "toUpperCase") {
        input.data = input.data.toUpperCase();
      } else if (check.kind === "startsWith") {
        if (!input.data.startsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { startsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "endsWith") {
        if (!input.data.endsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { endsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "datetime") {
        const regex = datetimeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "datetime",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "date") {
        const regex = dateRegex;
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "date",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "time") {
        const regex = timeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "time",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "duration") {
        if (!durationRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "duration",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ip") {
        if (!isValidIP(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ip",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "jwt") {
        if (!isValidJWT(input.data, check.alg)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "jwt",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cidr") {
        if (!isValidCidr(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cidr",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64") {
        if (!base64Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64url") {
        if (!base64urlRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _regex(regex, validation, message) {
    return this.refinement((data) => regex.test(data), {
      validation,
      code: ZodIssueCode.invalid_string,
      ...errorUtil.errToObj(message)
    });
  }
  _addCheck(check) {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  email(message) {
    return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
  }
  url(message) {
    return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
  }
  emoji(message) {
    return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
  }
  uuid(message) {
    return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
  }
  nanoid(message) {
    return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
  }
  cuid(message) {
    return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
  }
  cuid2(message) {
    return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
  }
  ulid(message) {
    return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
  }
  base64(message) {
    return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
  }
  base64url(message) {
    return this._addCheck({
      kind: "base64url",
      ...errorUtil.errToObj(message)
    });
  }
  jwt(options) {
    return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
  }
  ip(options) {
    return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
  }
  cidr(options) {
    return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
  }
  datetime(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "datetime",
        precision: null,
        offset: false,
        local: false,
        message: options
      });
    }
    return this._addCheck({
      kind: "datetime",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      offset: options?.offset ?? false,
      local: options?.local ?? false,
      ...errorUtil.errToObj(options?.message)
    });
  }
  date(message) {
    return this._addCheck({ kind: "date", message });
  }
  time(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "time",
        precision: null,
        message: options
      });
    }
    return this._addCheck({
      kind: "time",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      ...errorUtil.errToObj(options?.message)
    });
  }
  duration(message) {
    return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
  }
  regex(regex, message) {
    return this._addCheck({
      kind: "regex",
      regex,
      ...errorUtil.errToObj(message)
    });
  }
  includes(value, options) {
    return this._addCheck({
      kind: "includes",
      value,
      position: options?.position,
      ...errorUtil.errToObj(options?.message)
    });
  }
  startsWith(value, message) {
    return this._addCheck({
      kind: "startsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  endsWith(value, message) {
    return this._addCheck({
      kind: "endsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  min(minLength, message) {
    return this._addCheck({
      kind: "min",
      value: minLength,
      ...errorUtil.errToObj(message)
    });
  }
  max(maxLength, message) {
    return this._addCheck({
      kind: "max",
      value: maxLength,
      ...errorUtil.errToObj(message)
    });
  }
  length(len, message) {
    return this._addCheck({
      kind: "length",
      value: len,
      ...errorUtil.errToObj(message)
    });
  }
  /**
   * Equivalent to `.min(1)`
   */
  nonempty(message) {
    return this.min(1, errorUtil.errToObj(message));
  }
  trim() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "trim" }]
    });
  }
  toLowerCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toLowerCase" }]
    });
  }
  toUpperCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toUpperCase" }]
    });
  }
  get isDatetime() {
    return !!this._def.checks.find((ch) => ch.kind === "datetime");
  }
  get isDate() {
    return !!this._def.checks.find((ch) => ch.kind === "date");
  }
  get isTime() {
    return !!this._def.checks.find((ch) => ch.kind === "time");
  }
  get isDuration() {
    return !!this._def.checks.find((ch) => ch.kind === "duration");
  }
  get isEmail() {
    return !!this._def.checks.find((ch) => ch.kind === "email");
  }
  get isURL() {
    return !!this._def.checks.find((ch) => ch.kind === "url");
  }
  get isEmoji() {
    return !!this._def.checks.find((ch) => ch.kind === "emoji");
  }
  get isUUID() {
    return !!this._def.checks.find((ch) => ch.kind === "uuid");
  }
  get isNANOID() {
    return !!this._def.checks.find((ch) => ch.kind === "nanoid");
  }
  get isCUID() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid");
  }
  get isCUID2() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid2");
  }
  get isULID() {
    return !!this._def.checks.find((ch) => ch.kind === "ulid");
  }
  get isIP() {
    return !!this._def.checks.find((ch) => ch.kind === "ip");
  }
  get isCIDR() {
    return !!this._def.checks.find((ch) => ch.kind === "cidr");
  }
  get isBase64() {
    return !!this._def.checks.find((ch) => ch.kind === "base64");
  }
  get isBase64url() {
    return !!this._def.checks.find((ch) => ch.kind === "base64url");
  }
  get minLength() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxLength() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodString.create = (params) => {
  return new ZodString({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodString,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
var ZodNumber = class _ZodNumber extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
    this.step = this.multipleOf;
  }
  _parse(input) {
    if (this._def.coerce) {
      input.data = Number(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.number) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.number,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "int") {
        if (!util.isInteger(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: "integer",
            received: "float",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (floatSafeRemainder(input.data, check.value) !== 0) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "finite") {
        if (!Number.isFinite(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_finite,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodNumber({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodNumber({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  int(message) {
    return this._addCheck({
      kind: "int",
      message: errorUtil.toString(message)
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  finite(message) {
    return this._addCheck({
      kind: "finite",
      message: errorUtil.toString(message)
    });
  }
  safe(message) {
    return this._addCheck({
      kind: "min",
      inclusive: true,
      value: Number.MIN_SAFE_INTEGER,
      message: errorUtil.toString(message)
    })._addCheck({
      kind: "max",
      inclusive: true,
      value: Number.MAX_SAFE_INTEGER,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
  get isInt() {
    return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
  }
  get isFinite() {
    let max = null;
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
        return true;
      } else if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      } else if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return Number.isFinite(min) && Number.isFinite(max);
  }
};
ZodNumber.create = (params) => {
  return new ZodNumber({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodNumber,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodBigInt = class _ZodBigInt extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
  }
  _parse(input) {
    if (this._def.coerce) {
      try {
        input.data = BigInt(input.data);
      } catch {
        return this._getInvalidInput(input);
      }
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.bigint) {
      return this._getInvalidInput(input);
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            type: "bigint",
            minimum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            type: "bigint",
            maximum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (input.data % check.value !== BigInt(0)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _getInvalidInput(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.bigint,
      received: ctx.parsedType
    });
    return INVALID;
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodBigInt({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodBigInt({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodBigInt.create = (params) => {
  return new ZodBigInt({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodBigInt,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
var ZodBoolean = class extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = Boolean(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.boolean) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.boolean,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodBoolean.create = (params) => {
  return new ZodBoolean({
    typeName: ZodFirstPartyTypeKind.ZodBoolean,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodDate = class _ZodDate extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = new Date(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.date) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.date,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    if (Number.isNaN(input.data.getTime())) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_date
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.getTime() < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            message: check.message,
            inclusive: true,
            exact: false,
            minimum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.getTime() > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            message: check.message,
            inclusive: true,
            exact: false,
            maximum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return {
      status: status.value,
      value: new Date(input.data.getTime())
    };
  }
  _addCheck(check) {
    return new _ZodDate({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  min(minDate, message) {
    return this._addCheck({
      kind: "min",
      value: minDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  max(maxDate, message) {
    return this._addCheck({
      kind: "max",
      value: maxDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  get minDate() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min != null ? new Date(min) : null;
  }
  get maxDate() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max != null ? new Date(max) : null;
  }
};
ZodDate.create = (params) => {
  return new ZodDate({
    checks: [],
    coerce: params?.coerce || false,
    typeName: ZodFirstPartyTypeKind.ZodDate,
    ...processCreateParams(params)
  });
};
var ZodSymbol = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.symbol) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.symbol,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodSymbol.create = (params) => {
  return new ZodSymbol({
    typeName: ZodFirstPartyTypeKind.ZodSymbol,
    ...processCreateParams(params)
  });
};
var ZodUndefined = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.undefined,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodUndefined.create = (params) => {
  return new ZodUndefined({
    typeName: ZodFirstPartyTypeKind.ZodUndefined,
    ...processCreateParams(params)
  });
};
var ZodNull = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.null) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.null,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodNull.create = (params) => {
  return new ZodNull({
    typeName: ZodFirstPartyTypeKind.ZodNull,
    ...processCreateParams(params)
  });
};
var ZodAny = class extends ZodType {
  constructor() {
    super(...arguments);
    this._any = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodAny.create = (params) => {
  return new ZodAny({
    typeName: ZodFirstPartyTypeKind.ZodAny,
    ...processCreateParams(params)
  });
};
var ZodUnknown = class extends ZodType {
  constructor() {
    super(...arguments);
    this._unknown = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodUnknown.create = (params) => {
  return new ZodUnknown({
    typeName: ZodFirstPartyTypeKind.ZodUnknown,
    ...processCreateParams(params)
  });
};
var ZodNever = class extends ZodType {
  _parse(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.never,
      received: ctx.parsedType
    });
    return INVALID;
  }
};
ZodNever.create = (params) => {
  return new ZodNever({
    typeName: ZodFirstPartyTypeKind.ZodNever,
    ...processCreateParams(params)
  });
};
var ZodVoid = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.void,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodVoid.create = (params) => {
  return new ZodVoid({
    typeName: ZodFirstPartyTypeKind.ZodVoid,
    ...processCreateParams(params)
  });
};
var ZodArray = class _ZodArray extends ZodType {
  _parse(input) {
    const { ctx, status } = this._processInputParams(input);
    const def = this._def;
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (def.exactLength !== null) {
      const tooBig = ctx.data.length > def.exactLength.value;
      const tooSmall = ctx.data.length < def.exactLength.value;
      if (tooBig || tooSmall) {
        addIssueToContext(ctx, {
          code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
          minimum: tooSmall ? def.exactLength.value : void 0,
          maximum: tooBig ? def.exactLength.value : void 0,
          type: "array",
          inclusive: true,
          exact: true,
          message: def.exactLength.message
        });
        status.dirty();
      }
    }
    if (def.minLength !== null) {
      if (ctx.data.length < def.minLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.minLength.message
        });
        status.dirty();
      }
    }
    if (def.maxLength !== null) {
      if (ctx.data.length > def.maxLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.maxLength.message
        });
        status.dirty();
      }
    }
    if (ctx.common.async) {
      return Promise.all([...ctx.data].map((item, i) => {
        return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
      })).then((result2) => {
        return ParseStatus.mergeArray(status, result2);
      });
    }
    const result = [...ctx.data].map((item, i) => {
      return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
    });
    return ParseStatus.mergeArray(status, result);
  }
  get element() {
    return this._def.type;
  }
  min(minLength, message) {
    return new _ZodArray({
      ...this._def,
      minLength: { value: minLength, message: errorUtil.toString(message) }
    });
  }
  max(maxLength, message) {
    return new _ZodArray({
      ...this._def,
      maxLength: { value: maxLength, message: errorUtil.toString(message) }
    });
  }
  length(len, message) {
    return new _ZodArray({
      ...this._def,
      exactLength: { value: len, message: errorUtil.toString(message) }
    });
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodArray.create = (schema, params) => {
  return new ZodArray({
    type: schema,
    minLength: null,
    maxLength: null,
    exactLength: null,
    typeName: ZodFirstPartyTypeKind.ZodArray,
    ...processCreateParams(params)
  });
};
function deepPartialify(schema) {
  if (schema instanceof ZodObject) {
    const newShape = {};
    for (const key in schema.shape) {
      const fieldSchema = schema.shape[key];
      newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
    }
    return new ZodObject({
      ...schema._def,
      shape: () => newShape
    });
  } else if (schema instanceof ZodArray) {
    return new ZodArray({
      ...schema._def,
      type: deepPartialify(schema.element)
    });
  } else if (schema instanceof ZodOptional) {
    return ZodOptional.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodNullable) {
    return ZodNullable.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodTuple) {
    return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
  } else {
    return schema;
  }
}
var ZodObject = class _ZodObject extends ZodType {
  constructor() {
    super(...arguments);
    this._cached = null;
    this.nonstrict = this.passthrough;
    this.augment = this.extend;
  }
  _getCached() {
    if (this._cached !== null)
      return this._cached;
    const shape = this._def.shape();
    const keys = util.objectKeys(shape);
    this._cached = { shape, keys };
    return this._cached;
  }
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.object) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const { status, ctx } = this._processInputParams(input);
    const { shape, keys: shapeKeys } = this._getCached();
    const extraKeys = [];
    if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
      for (const key in ctx.data) {
        if (!shapeKeys.includes(key)) {
          extraKeys.push(key);
        }
      }
    }
    const pairs = [];
    for (const key of shapeKeys) {
      const keyValidator = shape[key];
      const value = ctx.data[key];
      pairs.push({
        key: { status: "valid", value: key },
        value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (this._def.catchall instanceof ZodNever) {
      const unknownKeys = this._def.unknownKeys;
      if (unknownKeys === "passthrough") {
        for (const key of extraKeys) {
          pairs.push({
            key: { status: "valid", value: key },
            value: { status: "valid", value: ctx.data[key] }
          });
        }
      } else if (unknownKeys === "strict") {
        if (extraKeys.length > 0) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.unrecognized_keys,
            keys: extraKeys
          });
          status.dirty();
        }
      } else if (unknownKeys === "strip") {
      } else {
        throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
      }
    } else {
      const catchall = this._def.catchall;
      for (const key of extraKeys) {
        const value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: catchall._parse(
            new ParseInputLazyPath(ctx, value, ctx.path, key)
            //, ctx.child(key), value, getParsedType(value)
          ),
          alwaysSet: key in ctx.data
        });
      }
    }
    if (ctx.common.async) {
      return Promise.resolve().then(async () => {
        const syncPairs = [];
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          syncPairs.push({
            key,
            value,
            alwaysSet: pair.alwaysSet
          });
        }
        return syncPairs;
      }).then((syncPairs) => {
        return ParseStatus.mergeObjectSync(status, syncPairs);
      });
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get shape() {
    return this._def.shape();
  }
  strict(message) {
    errorUtil.errToObj;
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strict",
      ...message !== void 0 ? {
        errorMap: (issue, ctx) => {
          const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
          if (issue.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }
      } : {}
    });
  }
  strip() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strip"
    });
  }
  passthrough() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "passthrough"
    });
  }
  // const AugmentFactory =
  //   <Def extends ZodObjectDef>(def: Def) =>
  //   <Augmentation extends ZodRawShape>(
  //     augmentation: Augmentation
  //   ): ZodObject<
  //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
  //     Def["unknownKeys"],
  //     Def["catchall"]
  //   > => {
  //     return new ZodObject({
  //       ...def,
  //       shape: () => ({
  //         ...def.shape(),
  //         ...augmentation,
  //       }),
  //     }) as any;
  //   };
  extend(augmentation) {
    return new _ZodObject({
      ...this._def,
      shape: () => ({
        ...this._def.shape(),
        ...augmentation
      })
    });
  }
  /**
   * Prior to zod@1.0.12 there was a bug in the
   * inferred type of merged objects. Please
   * upgrade if you are experiencing issues.
   */
  merge(merging) {
    const merged = new _ZodObject({
      unknownKeys: merging._def.unknownKeys,
      catchall: merging._def.catchall,
      shape: () => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }),
      typeName: ZodFirstPartyTypeKind.ZodObject
    });
    return merged;
  }
  // merge<
  //   Incoming extends AnyZodObject,
  //   Augmentation extends Incoming["shape"],
  //   NewOutput extends {
  //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
  //       ? Augmentation[k]["_output"]
  //       : k extends keyof Output
  //       ? Output[k]
  //       : never;
  //   },
  //   NewInput extends {
  //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
  //       ? Augmentation[k]["_input"]
  //       : k extends keyof Input
  //       ? Input[k]
  //       : never;
  //   }
  // >(
  //   merging: Incoming
  // ): ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"],
  //   NewOutput,
  //   NewInput
  // > {
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  setKey(key, schema) {
    return this.augment({ [key]: schema });
  }
  // merge<Incoming extends AnyZodObject>(
  //   merging: Incoming
  // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
  // ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"]
  // > {
  //   // const mergedShape = objectUtil.mergeShapes(
  //   //   this._def.shape(),
  //   //   merging._def.shape()
  //   // );
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  catchall(index) {
    return new _ZodObject({
      ...this._def,
      catchall: index
    });
  }
  pick(mask) {
    const shape = {};
    for (const key of util.objectKeys(mask)) {
      if (mask[key] && this.shape[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  omit(mask) {
    const shape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (!mask[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  /**
   * @deprecated
   */
  deepPartial() {
    return deepPartialify(this);
  }
  partial(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      const fieldSchema = this.shape[key];
      if (mask && !mask[key]) {
        newShape[key] = fieldSchema;
      } else {
        newShape[key] = fieldSchema.optional();
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  required(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (mask && !mask[key]) {
        newShape[key] = this.shape[key];
      } else {
        const fieldSchema = this.shape[key];
        let newField = fieldSchema;
        while (newField instanceof ZodOptional) {
          newField = newField._def.innerType;
        }
        newShape[key] = newField;
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
};
ZodObject.create = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.strictCreate = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strict",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.lazycreate = (shape, params) => {
  return new ZodObject({
    shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
var ZodUnion = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const options = this._def.options;
    function handleResults(results) {
      for (const result of results) {
        if (result.result.status === "valid") {
          return result.result;
        }
      }
      for (const result of results) {
        if (result.result.status === "dirty") {
          ctx.common.issues.push(...result.ctx.common.issues);
          return result.result;
        }
      }
      const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return Promise.all(options.map(async (option) => {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        return {
          result: await option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          }),
          ctx: childCtx
        };
      })).then(handleResults);
    } else {
      let dirty = void 0;
      const issues = [];
      for (const option of options) {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        const result = option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: childCtx
        });
        if (result.status === "valid") {
          return result;
        } else if (result.status === "dirty" && !dirty) {
          dirty = { result, ctx: childCtx };
        }
        if (childCtx.common.issues.length) {
          issues.push(childCtx.common.issues);
        }
      }
      if (dirty) {
        ctx.common.issues.push(...dirty.ctx.common.issues);
        return dirty.result;
      }
      const unionErrors = issues.map((issues2) => new ZodError(issues2));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
  }
  get options() {
    return this._def.options;
  }
};
ZodUnion.create = (types, params) => {
  return new ZodUnion({
    options: types,
    typeName: ZodFirstPartyTypeKind.ZodUnion,
    ...processCreateParams(params)
  });
};
var getDiscriminator = (type) => {
  if (type instanceof ZodLazy) {
    return getDiscriminator(type.schema);
  } else if (type instanceof ZodEffects) {
    return getDiscriminator(type.innerType());
  } else if (type instanceof ZodLiteral) {
    return [type.value];
  } else if (type instanceof ZodEnum) {
    return type.options;
  } else if (type instanceof ZodNativeEnum) {
    return util.objectValues(type.enum);
  } else if (type instanceof ZodDefault) {
    return getDiscriminator(type._def.innerType);
  } else if (type instanceof ZodUndefined) {
    return [void 0];
  } else if (type instanceof ZodNull) {
    return [null];
  } else if (type instanceof ZodOptional) {
    return [void 0, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodNullable) {
    return [null, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodBranded) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodReadonly) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodCatch) {
    return getDiscriminator(type._def.innerType);
  } else {
    return [];
  }
};
var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const discriminator = this.discriminator;
    const discriminatorValue = ctx.data[discriminator];
    const option = this.optionsMap.get(discriminatorValue);
    if (!option) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union_discriminator,
        options: Array.from(this.optionsMap.keys()),
        path: [discriminator]
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return option._parseAsync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    } else {
      return option._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    }
  }
  get discriminator() {
    return this._def.discriminator;
  }
  get options() {
    return this._def.options;
  }
  get optionsMap() {
    return this._def.optionsMap;
  }
  /**
   * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
   * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
   * have a different value for each object in the union.
   * @param discriminator the name of the discriminator property
   * @param types an array of object schemas
   * @param params
   */
  static create(discriminator, options, params) {
    const optionsMap = /* @__PURE__ */ new Map();
    for (const type of options) {
      const discriminatorValues = getDiscriminator(type.shape[discriminator]);
      if (!discriminatorValues.length) {
        throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
      }
      for (const value of discriminatorValues) {
        if (optionsMap.has(value)) {
          throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
        }
        optionsMap.set(value, type);
      }
    }
    return new _ZodDiscriminatedUnion({
      typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
      discriminator,
      options,
      optionsMap,
      ...processCreateParams(params)
    });
  }
};
function mergeValues(a, b) {
  const aType = getParsedType(a);
  const bType = getParsedType(b);
  if (a === b) {
    return { valid: true, data: a };
  } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
    const bKeys = util.objectKeys(b);
    const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
    if (a.length !== b.length) {
      return { valid: false };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
    return { valid: true, data: a };
  } else {
    return { valid: false };
  }
}
var ZodIntersection = class extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const handleParsed = (parsedLeft, parsedRight) => {
      if (isAborted(parsedLeft) || isAborted(parsedRight)) {
        return INVALID;
      }
      const merged = mergeValues(parsedLeft.value, parsedRight.value);
      if (!merged.valid) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_intersection_types
        });
        return INVALID;
      }
      if (isDirty(parsedLeft) || isDirty(parsedRight)) {
        status.dirty();
      }
      return { status: status.value, value: merged.data };
    };
    if (ctx.common.async) {
      return Promise.all([
        this._def.left._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }),
        this._def.right._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        })
      ]).then(([left, right]) => handleParsed(left, right));
    } else {
      return handleParsed(this._def.left._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }), this._def.right._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }));
    }
  }
};
ZodIntersection.create = (left, right, params) => {
  return new ZodIntersection({
    left,
    right,
    typeName: ZodFirstPartyTypeKind.ZodIntersection,
    ...processCreateParams(params)
  });
};
var ZodTuple = class _ZodTuple extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (ctx.data.length < this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_small,
        minimum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      return INVALID;
    }
    const rest = this._def.rest;
    if (!rest && ctx.data.length > this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_big,
        maximum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      status.dirty();
    }
    const items = [...ctx.data].map((item, itemIndex) => {
      const schema = this._def.items[itemIndex] || this._def.rest;
      if (!schema)
        return null;
      return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
    }).filter((x) => !!x);
    if (ctx.common.async) {
      return Promise.all(items).then((results) => {
        return ParseStatus.mergeArray(status, results);
      });
    } else {
      return ParseStatus.mergeArray(status, items);
    }
  }
  get items() {
    return this._def.items;
  }
  rest(rest) {
    return new _ZodTuple({
      ...this._def,
      rest
    });
  }
};
ZodTuple.create = (schemas, params) => {
  if (!Array.isArray(schemas)) {
    throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
  }
  return new ZodTuple({
    items: schemas,
    typeName: ZodFirstPartyTypeKind.ZodTuple,
    rest: null,
    ...processCreateParams(params)
  });
};
var ZodRecord = class _ZodRecord extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const pairs = [];
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    for (const key in ctx.data) {
      pairs.push({
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
        value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (ctx.common.async) {
      return ParseStatus.mergeObjectAsync(status, pairs);
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get element() {
    return this._def.valueType;
  }
  static create(first, second, third) {
    if (second instanceof ZodType) {
      return new _ZodRecord({
        keyType: first,
        valueType: second,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(third)
      });
    }
    return new _ZodRecord({
      keyType: ZodString.create(),
      valueType: first,
      typeName: ZodFirstPartyTypeKind.ZodRecord,
      ...processCreateParams(second)
    });
  }
};
var ZodMap = class extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.map) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.map,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    const pairs = [...ctx.data.entries()].map(([key, value], index) => {
      return {
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
        value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
      };
    });
    if (ctx.common.async) {
      const finalMap = /* @__PURE__ */ new Map();
      return Promise.resolve().then(async () => {
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          if (key.status === "aborted" || value.status === "aborted") {
            return INVALID;
          }
          if (key.status === "dirty" || value.status === "dirty") {
            status.dirty();
          }
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      });
    } else {
      const finalMap = /* @__PURE__ */ new Map();
      for (const pair of pairs) {
        const key = pair.key;
        const value = pair.value;
        if (key.status === "aborted" || value.status === "aborted") {
          return INVALID;
        }
        if (key.status === "dirty" || value.status === "dirty") {
          status.dirty();
        }
        finalMap.set(key.value, value.value);
      }
      return { status: status.value, value: finalMap };
    }
  }
};
ZodMap.create = (keyType, valueType, params) => {
  return new ZodMap({
    valueType,
    keyType,
    typeName: ZodFirstPartyTypeKind.ZodMap,
    ...processCreateParams(params)
  });
};
var ZodSet = class _ZodSet extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.set) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.set,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const def = this._def;
    if (def.minSize !== null) {
      if (ctx.data.size < def.minSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.minSize.message
        });
        status.dirty();
      }
    }
    if (def.maxSize !== null) {
      if (ctx.data.size > def.maxSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.maxSize.message
        });
        status.dirty();
      }
    }
    const valueType = this._def.valueType;
    function finalizeSet(elements2) {
      const parsedSet = /* @__PURE__ */ new Set();
      for (const element of elements2) {
        if (element.status === "aborted")
          return INVALID;
        if (element.status === "dirty")
          status.dirty();
        parsedSet.add(element.value);
      }
      return { status: status.value, value: parsedSet };
    }
    const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    if (ctx.common.async) {
      return Promise.all(elements).then((elements2) => finalizeSet(elements2));
    } else {
      return finalizeSet(elements);
    }
  }
  min(minSize, message) {
    return new _ZodSet({
      ...this._def,
      minSize: { value: minSize, message: errorUtil.toString(message) }
    });
  }
  max(maxSize, message) {
    return new _ZodSet({
      ...this._def,
      maxSize: { value: maxSize, message: errorUtil.toString(message) }
    });
  }
  size(size, message) {
    return this.min(size, message).max(size, message);
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodSet.create = (valueType, params) => {
  return new ZodSet({
    valueType,
    minSize: null,
    maxSize: null,
    typeName: ZodFirstPartyTypeKind.ZodSet,
    ...processCreateParams(params)
  });
};
var ZodFunction = class _ZodFunction extends ZodType {
  constructor() {
    super(...arguments);
    this.validate = this.implement;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.function) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.function,
        received: ctx.parsedType
      });
      return INVALID;
    }
    function makeArgsIssue(args, error) {
      return makeIssue({
        data: args,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_arguments,
          argumentsError: error
        }
      });
    }
    function makeReturnsIssue(returns, error) {
      return makeIssue({
        data: returns,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_return_type,
          returnTypeError: error
        }
      });
    }
    const params = { errorMap: ctx.common.contextualErrorMap };
    const fn = ctx.data;
    if (this._def.returns instanceof ZodPromise) {
      const me = this;
      return OK(async function(...args) {
        const error = new ZodError([]);
        const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
          error.addIssue(makeArgsIssue(args, e));
          throw error;
        });
        const result = await Reflect.apply(fn, this, parsedArgs);
        const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
          error.addIssue(makeReturnsIssue(result, e));
          throw error;
        });
        return parsedReturns;
      });
    } else {
      const me = this;
      return OK(function(...args) {
        const parsedArgs = me._def.args.safeParse(args, params);
        if (!parsedArgs.success) {
          throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
        }
        const result = Reflect.apply(fn, this, parsedArgs.data);
        const parsedReturns = me._def.returns.safeParse(result, params);
        if (!parsedReturns.success) {
          throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
        }
        return parsedReturns.data;
      });
    }
  }
  parameters() {
    return this._def.args;
  }
  returnType() {
    return this._def.returns;
  }
  args(...items) {
    return new _ZodFunction({
      ...this._def,
      args: ZodTuple.create(items).rest(ZodUnknown.create())
    });
  }
  returns(returnType) {
    return new _ZodFunction({
      ...this._def,
      returns: returnType
    });
  }
  implement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  strictImplement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  static create(args, returns, params) {
    return new _ZodFunction({
      args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
      returns: returns || ZodUnknown.create(),
      typeName: ZodFirstPartyTypeKind.ZodFunction,
      ...processCreateParams(params)
    });
  }
};
var ZodLazy = class extends ZodType {
  get schema() {
    return this._def.getter();
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const lazySchema = this._def.getter();
    return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
  }
};
ZodLazy.create = (getter, params) => {
  return new ZodLazy({
    getter,
    typeName: ZodFirstPartyTypeKind.ZodLazy,
    ...processCreateParams(params)
  });
};
var ZodLiteral = class extends ZodType {
  _parse(input) {
    if (input.data !== this._def.value) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_literal,
        expected: this._def.value
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
  get value() {
    return this._def.value;
  }
};
ZodLiteral.create = (value, params) => {
  return new ZodLiteral({
    value,
    typeName: ZodFirstPartyTypeKind.ZodLiteral,
    ...processCreateParams(params)
  });
};
function createZodEnum(values, params) {
  return new ZodEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodEnum,
    ...processCreateParams(params)
  });
}
var ZodEnum = class _ZodEnum extends ZodType {
  _parse(input) {
    if (typeof input.data !== "string") {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(this._def.values);
    }
    if (!this._cache.has(input.data)) {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get options() {
    return this._def.values;
  }
  get enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Values() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  extract(values, newDef = this._def) {
    return _ZodEnum.create(values, {
      ...this._def,
      ...newDef
    });
  }
  exclude(values, newDef = this._def) {
    return _ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
      ...this._def,
      ...newDef
    });
  }
};
ZodEnum.create = createZodEnum;
var ZodNativeEnum = class extends ZodType {
  _parse(input) {
    const nativeEnumValues = util.getValidEnumValues(this._def.values);
    const ctx = this._getOrReturnCtx(input);
    if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(util.getValidEnumValues(this._def.values));
    }
    if (!this._cache.has(input.data)) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get enum() {
    return this._def.values;
  }
};
ZodNativeEnum.create = (values, params) => {
  return new ZodNativeEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
    ...processCreateParams(params)
  });
};
var ZodPromise = class extends ZodType {
  unwrap() {
    return this._def.type;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.promise,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
    return OK(promisified.then((data) => {
      return this._def.type.parseAsync(data, {
        path: ctx.path,
        errorMap: ctx.common.contextualErrorMap
      });
    }));
  }
};
ZodPromise.create = (schema, params) => {
  return new ZodPromise({
    type: schema,
    typeName: ZodFirstPartyTypeKind.ZodPromise,
    ...processCreateParams(params)
  });
};
var ZodEffects = class extends ZodType {
  innerType() {
    return this._def.schema;
  }
  sourceType() {
    return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const effect = this._def.effect || null;
    const checkCtx = {
      addIssue: (arg) => {
        addIssueToContext(ctx, arg);
        if (arg.fatal) {
          status.abort();
        } else {
          status.dirty();
        }
      },
      get path() {
        return ctx.path;
      }
    };
    checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
    if (effect.type === "preprocess") {
      const processed = effect.transform(ctx.data, checkCtx);
      if (ctx.common.async) {
        return Promise.resolve(processed).then(async (processed2) => {
          if (status.value === "aborted")
            return INVALID;
          const result = await this._def.schema._parseAsync({
            data: processed2,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        });
      } else {
        if (status.value === "aborted")
          return INVALID;
        const result = this._def.schema._parseSync({
          data: processed,
          path: ctx.path,
          parent: ctx
        });
        if (result.status === "aborted")
          return INVALID;
        if (result.status === "dirty")
          return DIRTY(result.value);
        if (status.value === "dirty")
          return DIRTY(result.value);
        return result;
      }
    }
    if (effect.type === "refinement") {
      const executeRefinement = (acc) => {
        const result = effect.refinement(acc, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(result);
        }
        if (result instanceof Promise) {
          throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        }
        return acc;
      };
      if (ctx.common.async === false) {
        const inner = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inner.status === "aborted")
          return INVALID;
        if (inner.status === "dirty")
          status.dirty();
        executeRefinement(inner.value);
        return { status: status.value, value: inner.value };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          return executeRefinement(inner.value).then(() => {
            return { status: status.value, value: inner.value };
          });
        });
      }
    }
    if (effect.type === "transform") {
      if (ctx.common.async === false) {
        const base = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (!isValid(base))
          return INVALID;
        const result = effect.transform(base.value, checkCtx);
        if (result instanceof Promise) {
          throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
        }
        return { status: status.value, value: result };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
          if (!isValid(base))
            return INVALID;
          return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
            status: status.value,
            value: result
          }));
        });
      }
    }
    util.assertNever(effect);
  }
};
ZodEffects.create = (schema, effect, params) => {
  return new ZodEffects({
    schema,
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    effect,
    ...processCreateParams(params)
  });
};
ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
  return new ZodEffects({
    schema,
    effect: { type: "preprocess", transform: preprocess },
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    ...processCreateParams(params)
  });
};
var ZodOptional = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.undefined) {
      return OK(void 0);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodOptional.create = (type, params) => {
  return new ZodOptional({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodOptional,
    ...processCreateParams(params)
  });
};
var ZodNullable = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.null) {
      return OK(null);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodNullable.create = (type, params) => {
  return new ZodNullable({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodNullable,
    ...processCreateParams(params)
  });
};
var ZodDefault = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    let data = ctx.data;
    if (ctx.parsedType === ZodParsedType.undefined) {
      data = this._def.defaultValue();
    }
    return this._def.innerType._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  removeDefault() {
    return this._def.innerType;
  }
};
ZodDefault.create = (type, params) => {
  return new ZodDefault({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodDefault,
    defaultValue: typeof params.default === "function" ? params.default : () => params.default,
    ...processCreateParams(params)
  });
};
var ZodCatch = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const newCtx = {
      ...ctx,
      common: {
        ...ctx.common,
        issues: []
      }
    };
    const result = this._def.innerType._parse({
      data: newCtx.data,
      path: newCtx.path,
      parent: {
        ...newCtx
      }
    });
    if (isAsync(result)) {
      return result.then((result2) => {
        return {
          status: "valid",
          value: result2.status === "valid" ? result2.value : this._def.catchValue({
            get error() {
              return new ZodError(newCtx.common.issues);
            },
            input: newCtx.data
          })
        };
      });
    } else {
      return {
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      };
    }
  }
  removeCatch() {
    return this._def.innerType;
  }
};
ZodCatch.create = (type, params) => {
  return new ZodCatch({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodCatch,
    catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
    ...processCreateParams(params)
  });
};
var ZodNaN = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.nan) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.nan,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
};
ZodNaN.create = (params) => {
  return new ZodNaN({
    typeName: ZodFirstPartyTypeKind.ZodNaN,
    ...processCreateParams(params)
  });
};
var BRAND = Symbol("zod_brand");
var ZodBranded = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const data = ctx.data;
    return this._def.type._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  unwrap() {
    return this._def.type;
  }
};
var ZodPipeline = class _ZodPipeline extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.common.async) {
      const handleAsync = async () => {
        const inResult = await this._def.in._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty") {
          status.dirty();
          return DIRTY(inResult.value);
        } else {
          return this._def.out._parseAsync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
        }
      };
      return handleAsync();
    } else {
      const inResult = this._def.in._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
      if (inResult.status === "aborted")
        return INVALID;
      if (inResult.status === "dirty") {
        status.dirty();
        return {
          status: "dirty",
          value: inResult.value
        };
      } else {
        return this._def.out._parseSync({
          data: inResult.value,
          path: ctx.path,
          parent: ctx
        });
      }
    }
  }
  static create(a, b) {
    return new _ZodPipeline({
      in: a,
      out: b,
      typeName: ZodFirstPartyTypeKind.ZodPipeline
    });
  }
};
var ZodReadonly = class extends ZodType {
  _parse(input) {
    const result = this._def.innerType._parse(input);
    const freeze = (data) => {
      if (isValid(data)) {
        data.value = Object.freeze(data.value);
      }
      return data;
    };
    return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodReadonly.create = (type, params) => {
  return new ZodReadonly({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodReadonly,
    ...processCreateParams(params)
  });
};
function cleanParams(params, data) {
  const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
  const p2 = typeof p === "string" ? { message: p } : p;
  return p2;
}
function custom(check, _params = {}, fatal) {
  if (check)
    return ZodAny.create().superRefine((data, ctx) => {
      const r = check(data);
      if (r instanceof Promise) {
        return r.then((r2) => {
          if (!r2) {
            const params = cleanParams(_params, data);
            const _fatal = params.fatal ?? fatal ?? true;
            ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
          }
        });
      }
      if (!r) {
        const params = cleanParams(_params, data);
        const _fatal = params.fatal ?? fatal ?? true;
        ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
      }
      return;
    });
  return ZodAny.create();
}
var late = {
  object: ZodObject.lazycreate
};
var ZodFirstPartyTypeKind;
(function(ZodFirstPartyTypeKind2) {
  ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
  ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
  ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
  ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
  ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
  ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
  ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
  ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
  ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
  ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
  ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
  ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
  ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
  ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
  ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
  ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
  ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
  ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
  ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
  ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
  ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
  ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
  ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
  ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
  ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
  ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
  ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
  ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
  ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
  ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
  ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
  ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
  ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
  ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
  ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
  ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
})(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
var instanceOfType = (cls, params = {
  message: `Input not instance of ${cls.name}`
}) => custom((data) => data instanceof cls, params);
var stringType = ZodString.create;
var numberType = ZodNumber.create;
var nanType = ZodNaN.create;
var bigIntType = ZodBigInt.create;
var booleanType = ZodBoolean.create;
var dateType = ZodDate.create;
var symbolType = ZodSymbol.create;
var undefinedType = ZodUndefined.create;
var nullType = ZodNull.create;
var anyType = ZodAny.create;
var unknownType = ZodUnknown.create;
var neverType = ZodNever.create;
var voidType = ZodVoid.create;
var arrayType = ZodArray.create;
var objectType = ZodObject.create;
var strictObjectType = ZodObject.strictCreate;
var unionType = ZodUnion.create;
var discriminatedUnionType = ZodDiscriminatedUnion.create;
var intersectionType = ZodIntersection.create;
var tupleType = ZodTuple.create;
var recordType = ZodRecord.create;
var mapType = ZodMap.create;
var setType = ZodSet.create;
var functionType = ZodFunction.create;
var lazyType = ZodLazy.create;
var literalType = ZodLiteral.create;
var enumType = ZodEnum.create;
var nativeEnumType = ZodNativeEnum.create;
var promiseType = ZodPromise.create;
var effectsType = ZodEffects.create;
var optionalType = ZodOptional.create;
var nullableType = ZodNullable.create;
var preprocessType = ZodEffects.createWithPreprocess;
var pipelineType = ZodPipeline.create;
var ostring = () => stringType().optional();
var onumber = () => numberType().optional();
var oboolean = () => booleanType().optional();
var coerce = {
  string: ((arg) => ZodString.create({ ...arg, coerce: true })),
  number: ((arg) => ZodNumber.create({ ...arg, coerce: true })),
  boolean: ((arg) => ZodBoolean.create({
    ...arg,
    coerce: true
  })),
  bigint: ((arg) => ZodBigInt.create({ ...arg, coerce: true })),
  date: ((arg) => ZodDate.create({ ...arg, coerce: true }))
};
var NEVER = INVALID;

// src/lib/planner.ts
import { env } from "cloudflare:workers";

// src/lib/subjects.ts
var subjectIds = ["general", "matematicas", "fisica", "tecnologia", "ingles", "filosofia", "historia", "lengua", "biologia", "quimica", "mates-sociales", "empresa", "geografia", "arte", "dibujo"];
var subjects = { general: "General", matematicas: "Matem\xE1ticas II", fisica: "F\xEDsica", tecnologia: "Tecnolog\xEDa e Ingenier\xEDa II", ingles: "Ingl\xE9s", filosofia: "Historia de la Filosof\xEDa", historia: "Historia de Espa\xF1a", lengua: "Lengua Castellana y Literatura II", biologia: "Biolog\xEDa", quimica: "Qu\xEDmica", "mates-sociales": "Matem\xE1ticas Aplicadas a las Ciencias Sociales II", empresa: "Empresa y Dise\xF1o de Modelos de Negocio", geografia: "Geograf\xEDa", arte: "Historia del Arte", dibujo: "Dibujo T\xE9cnico II" };
var colors = Object.fromEntries(subjectIds.map((s, i) => [s, ["#e9e5de", "#dce6fb", "#fbe0cb", "#dce9dd", "#eee0f3", "#f3e9c7", "#f1dada", "#dcebea", "#d6eacd", "#d0e8ee", "#e2ddfa", "#f9e3ba", "#d6e6db", "#f4d9e0", "#dfdff2"][i]]));

// src/lib/bach-track.ts
var bachTracks = ["ciencias", "tecnologico", "sociales", "humanistico"];
var bachTrackLabels = {
  ciencias: "Ciencias",
  tecnologico: "Tecnol\xF3gico",
  sociales: "Ciencias Sociales",
  humanistico: "Humanidades"
};
var allSubjects = subjectIds.filter((id2) => id2 !== "general");
var core = ["ingles", "filosofia", "historia", "lengua"];
var presets = {
  tecnologico: ["matematicas", "fisica", "tecnologia", "ingles", "filosofia", "historia"],
  ciencias: ["matematicas", "biologia", "quimica", "fisica", ...core],
  sociales: ["mates-sociales", "empresa", "geografia", "arte", ...core],
  humanistico: ["arte", "geografia", ...core]
};
function suggestedSubjects(track) {
  return bachTracks.includes(track) ? presets[track] : allSubjects;
}
function selectedSubjects(track, stored) {
  if (stored) try {
    const ids = JSON.parse(stored);
    if (Array.isArray(ids)) {
      const valid = allSubjects.filter((id2) => ids.includes(id2));
      if (valid.length) return valid;
    }
  } catch {
  }
  return suggestedSubjects(track);
}

// src/lib/pau-scenario.ts
var grade = external_exports.string().max(12);
var weight = external_exports.enum(["0", "0.1", "0.2"]);
var scenarioSchema = external_exports.object({
  mathName: external_exports.enum(["", "Matem\xE1ticas II", "Matem\xE1ticas Aplicadas a las Ciencias Sociales II", "Lat\xEDn II"]).default("Matem\xE1ticas II"),
  first: grade,
  second: grade,
  official: grade,
  mode: external_exports.enum(["courses", "official"]),
  grades: external_exports.array(grade).length(4),
  modality: weight,
  extra: external_exports.array(external_exports.object({ name: external_exports.string().max(100), grade, weight })).max(12),
  degree: external_exports.string().max(120),
  university: external_exports.string().max(120),
  target: grade
});

// src/lib/theme.ts
var themes = ["light", "dark", "auto"];

// src/lib/grades-math.ts
var PERCENT_TOLERANCE = 1e-6;
function percentTotal(categories) {
  return categories.reduce((total, category) => total + category.percent, 0);
}
function percentsAddUp(categories) {
  return Math.abs(percentTotal(categories) - 100) < PERCENT_TOLERANCE;
}

// src/lib/grades-schema.ts
var CUSTOM_SUBJECT_PREFIX = "propia-";
var MAX_GRADE_ITEMS = 500;
var MAX_CUSTOM_SUBJECTS = 30;
var MAX_CATEGORIES = 10;
var FIRST_YEAR_KEY = "grades_first_year";
var DISMISSED_KEY = "grades_dismissed";
var MAX_DISMISSED = 300;
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var pauSubjects = subjectIds.filter((id2) => id2 !== "general");
var isPauSubject = (id2) => pauSubjects.includes(id2);
var isCustomSubject = (id2) => id2.startsWith(CUSTOM_SUBJECT_PREFIX) && UUID.test(id2.slice(CUSTOM_SUBJECT_PREFIX.length));
var es = (message) => ({ errorMap: () => ({ message }) });
var hasTwoDecimals = (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
var isRealDate = (value) => {
  const date = /* @__PURE__ */ new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
function gradeNumber(label) {
  return external_exports.number(es(`${label}: escribe un n\xFAmero del 0 al 10.`)).min(0, `${label}: el m\xEDnimo es 0.`).max(10, `${label}: el m\xE1ximo es 10.`).refine(hasTwoDecimals, `${label}: usa como mucho dos decimales.`);
}
var subjectIdSchema = external_exports.string(es("Falta la asignatura.")).refine((id2) => isPauSubject(id2) || isCustomSubject(id2), "Esa asignatura no existe.");
var categorySchema = external_exports.object(
  {
    id: external_exports.string(es("Categor\xEDa no v\xE1lida.")).regex(/^[\w-]{1,40}$/, "Categor\xEDa no v\xE1lida."),
    name: external_exports.string(es("Ponle nombre a cada categor\xEDa.")).trim().min(1, "Ponle nombre a cada categor\xEDa.").max(40, "El nombre de una categor\xEDa puede tener como mucho 40 letras."),
    percent: external_exports.number(es("Escribe el porcentaje de cada categor\xEDa.")).gt(0, "Cada categor\xEDa tiene que valer m\xE1s del 0 %.").max(100, "Una categor\xEDa no puede valer m\xE1s del 100 %.").refine(hasTwoDecimals, "Los porcentajes pueden tener como mucho dos decimales.")
  },
  es("Revisa las categor\xEDas.")
);
var termWeight = external_exports.number(es("Escribe el peso de cada trimestre.")).min(0, "El peso de un trimestre no puede ser negativo.").max(100, "El peso de un trimestre puede ser como mucho 100.").refine(hasTwoDecimals, "Los pesos pueden tener como mucho dos decimales.");
var subjectConfigSchema = external_exports.object(
  {
    /** Solo en las asignaturas propias; en las de la PAU el nombre sale de subjects.ts. */
    name: external_exports.string(es("Escribe el nombre de la asignatura.")).trim().max(60, "El nombre puede tener como mucho 60 letras.").default(""),
    countsForMean: external_exports.boolean(es("Indica si la asignatura cuenta para la media.")).default(true),
    categories: external_exports.array(categorySchema, es("Revisa las categor\xEDas.")).min(1, "A\xF1ade al menos una categor\xEDa.").max(MAX_CATEGORIES, `Puedes tener como mucho ${MAX_CATEGORIES} categor\xEDas.`),
    mode: external_exports.enum(["trimestres", "continua"], es("Elige c\xF3mo se calcula la nota final.")).default("trimestres"),
    termWeights: external_exports.tuple([termWeight, termWeight, termWeight], es("Faltan los pesos de los trimestres.")).default([1, 1, 1]),
    retakePolicy: external_exports.enum(["sustituye", "la_mas_alta", "maximo_5"], es("Elige c\xF3mo cuentan las recuperaciones.")).default("la_mas_alta"),
    termTarget: gradeNumber("Objetivo del trimestre").nullable().default(null),
    courseTarget: gradeNumber("Objetivo del curso").nullable().default(null)
  },
  es("Faltan los datos de la asignatura.")
).superRefine((config, ctx) => {
  if (!percentsAddUp(config.categories)) {
    const total = percentTotal(config.categories).toLocaleString("es-ES", { maximumFractionDigits: 2 });
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: ["categories"], message: `Los porcentajes suman ${total} % y tienen que sumar 100 %.` });
  }
  const names = config.categories.map((category) => category.name.toLocaleLowerCase("es-ES"));
  if (new Set(names).size !== names.length) {
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: ["categories"], message: "Hay dos categor\xEDas con el mismo nombre." });
  }
  const ids = config.categories.map((category) => category.id);
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: ["categories"], message: "Categor\xEDa repetida." });
  }
  if (!config.termWeights.some((weight2) => weight2 > 0)) {
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: ["termWeights"], message: "Al menos un trimestre tiene que tener peso." });
  }
});
var gradeItemSchema = external_exports.object(
  {
    id: external_exports.string(es("Falta el identificador de la nota.")).regex(UUID, "Identificador de nota no v\xE1lido."),
    subject: subjectIdSchema,
    kind: external_exports.enum(["nota", "recuperacion_trimestre", "recuperacion_final"], es("Tipo de nota no v\xE1lido.")),
    term: external_exports.number(es("Elige un trimestre.")).int("Elige un trimestre.").min(0, "Elige un trimestre.").max(3, "Elige un trimestre."),
    category: external_exports.string(es("Elige una categor\xEDa.")).max(40, "Categor\xEDa no v\xE1lida.").default(""),
    title: external_exports.string(es("Ponle un t\xEDtulo.")).trim().min(1, "Ponle un t\xEDtulo.").max(120, "El t\xEDtulo puede tener como mucho 120 letras."),
    date: external_exports.string(es("Escribe la fecha.")).regex(/^\d{4}-\d{2}-\d{2}$/, "Escribe una fecha v\xE1lida.").refine(isRealDate, "Escribe una fecha v\xE1lida."),
    mark: gradeNumber("La nota"),
    weight: external_exports.number(es("El peso tiene que ser un n\xFAmero.")).gt(0, "El peso tiene que ser mayor que 0.").max(100, "El peso puede ser como mucho 100.").refine(hasTwoDecimals, "El peso puede tener como mucho dos decimales.").default(1),
    /** Examen de la Agenda al que pertenece la nota. Vacío: no está enlazada. */
    entryId: external_exports.string(es("Examen de la Agenda no v\xE1lido.")).max(180, "Examen de la Agenda no v\xE1lido.").nullable().default("").transform((value) => value ?? "")
  },
  es("Faltan los datos de la nota.")
).superRefine((item, ctx) => {
  if (item.kind === "recuperacion_final" && item.term !== 0) {
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: ["term"], message: "La recuperaci\xF3n final no va en ning\xFAn trimestre." });
  }
  if (item.kind !== "recuperacion_final" && item.term < 1) {
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: ["term"], message: "Elige un trimestre del 1 al 3." });
  }
  if (item.kind === "nota" && !item.category) {
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: ["category"], message: "Elige una categor\xEDa." });
  }
}).transform((item) => item.kind === "nota" ? item : { ...item, category: "", weight: 1 });
var firstYearSchema = external_exports.object(
  {
    mean: gradeNumber("La media de 1.\xBA").nullable().default(null),
    subjects: external_exports.number(es("Escribe cu\xE1ntas asignaturas tuviste en 1.\xBA.")).int("El n\xFAmero de asignaturas tiene que ser un n\xFAmero entero.").min(1, "Pon al menos 1 asignatura en 1.\xBA.").max(30, "Como mucho 30 asignaturas en 1.\xBA.").nullable().default(null)
  },
  es("Faltan los datos de 1.\xBA.")
);
var dismissedKeySchema = external_exports.string(es("Aviso no v\xE1lido.")).min(1, "Aviso no v\xE1lido.").max(200, "Aviso no v\xE1lido.");
var dismissedSchema = external_exports.array(dismissedKeySchema).max(MAX_DISMISSED);
function addDismissed(list, key) {
  return [...list.filter((item) => item !== key), key].slice(-MAX_DISMISSED);
}
function defaultSubjectConfig(name = "") {
  return {
    name,
    countsForMean: true,
    categories: [{ id: "general", name: "General", percent: 100 }],
    mode: "trimestres",
    termWeights: [1, 1, 1],
    retakePolicy: "la_mas_alta",
    termTarget: null,
    courseTarget: null
  };
}
function parseJson(text3) {
  if (typeof text3 !== "string") return void 0;
  try {
    return JSON.parse(text3);
  } catch {
    return void 0;
  }
}
function parseStoredConfig(subject, text3) {
  if (!isPauSubject(subject) && !isCustomSubject(subject)) return null;
  const result = subjectConfigSchema.safeParse(parseJson(text3));
  if (!result.success) return null;
  if (isCustomSubject(subject) && !result.data.name) return null;
  return result.data;
}
function parseStoredGrades(rows, warn = console.warn) {
  const items = [];
  for (const row of rows.items) {
    const result = gradeItemSchema.safeParse(row);
    if (result.success) items.push(result.data);
    else warn(`Notas: se ignora una nota con datos incorrectos (${describeRow(row)}).`);
  }
  const configs = {};
  for (const row of rows.configs) {
    const subject = typeof row.subject === "string" ? row.subject : "";
    const config = parseStoredConfig(subject, row.config);
    if (config) configs[subject] = config;
    else warn(`Notas: se ignora la configuraci\xF3n de "${subject}" porque tiene datos incorrectos.`);
  }
  let firstYear = { mean: null, subjects: null };
  if (rows.firstYear !== null && rows.firstYear !== void 0) {
    const result = firstYearSchema.safeParse(parseJson(rows.firstYear));
    if (result.success) firstYear = result.data;
    else warn("Notas: se ignora la media de 1.\xBA guardada porque tiene datos incorrectos.");
  }
  let dismissed = [];
  if (rows.dismissed !== null && rows.dismissed !== void 0) {
    const result = dismissedSchema.safeParse(parseJson(rows.dismissed));
    if (result.success) dismissed = result.data;
    else warn("Notas: se ignoran los avisos descartados guardados porque tienen datos incorrectos.");
  }
  return { items, configs, firstYear, dismissed };
}
function describeRow(row) {
  const id2 = row && typeof row === "object" && "id" in row ? String(row.id) : "";
  return id2 ? "id " + id2 : "sin id";
}

// src/lib/grades-store.ts
var GradesError = class extends Error {
};
var GRADES_ACTIONS = [
  "grades_save_item",
  "grades_delete_item",
  "grades_save_subject",
  "grades_delete_subject",
  "grades_first_year",
  "grades_dismiss_alert"
];
var isGradesAction = (action) => GRADES_ACTIONS.includes(action);
var uuidSchema = external_exports.string({ errorMap: () => ({ message: "Nota no v\xE1lida." }) }).uuid("Nota no v\xE1lida.");
var subjectSchema = external_exports.string({ errorMap: () => ({ message: "Falta la asignatura." }) }).min(1, "Falta la asignatura.").max(60, "Asignatura no v\xE1lida.");
async function readGrades(db2, userId) {
  const [items, configs, settings2] = await Promise.all([
    db2.prepare(
      `SELECT id, subject, kind, term, category, title, date, mark, weight, entry_id AS entryId
         FROM grade_items WHERE user_id = ? ORDER BY date, updated_at`
    ).bind(userId).all(),
    db2.prepare("SELECT subject, config FROM subject_grading WHERE user_id = ?").bind(userId).all(),
    db2.prepare("SELECT key, value FROM settings WHERE user_id = ? AND key IN (?, ?)").bind(userId, FIRST_YEAR_KEY, DISMISSED_KEY).all()
  ]);
  const setting = (key) => settings2.results.find((row) => row.key === key)?.value ?? null;
  return parseStoredGrades({
    items: items.results,
    configs: configs.results,
    firstYear: setting(FIRST_YEAR_KEY),
    dismissed: setting(DISMISSED_KEY)
  });
}
async function gradesAction(db2, userId, body) {
  switch (body.action) {
    case "grades_save_item":
      return saveItem(db2, userId, body.item);
    case "grades_delete_item":
      return deleteItem(db2, userId, body.id);
    case "grades_save_subject":
      return saveSubject(db2, userId, body.subject, body.config);
    case "grades_delete_subject":
      return deleteSubject(db2, userId, body.subject);
    case "grades_first_year":
      return saveFirstYear(db2, userId, body.value);
    case "grades_dismiss_alert":
      return dismissAlert(db2, userId, body.key);
    default:
      throw new GradesError("Acci\xF3n no admitida.");
  }
}
async function loadConfig(db2, userId, subject) {
  const text3 = await db2.prepare("SELECT config FROM subject_grading WHERE user_id = ? AND subject = ?").bind(userId, subject).first("config");
  const stored = text3 === null ? null : parseStoredConfig(subject, text3);
  if (stored) return stored;
  return isCustomSubject(subject) ? null : defaultSubjectConfig();
}
async function saveItem(db2, userId, input) {
  const item = gradeItemSchema.parse(input);
  const config = await loadConfig(db2, userId, item.subject);
  if (!config) throw new GradesError("Esa asignatura ya no est\xE1 en tus notas.");
  if (item.kind === "nota" && !config.categories.some((category) => category.id === item.category)) {
    throw new GradesError("Esa categor\xEDa ya no existe en la asignatura. Elige otra.");
  }
  const counts = await db2.prepare(
    `SELECT
        (SELECT COUNT(*) FROM grade_items WHERE user_id = ?1) AS total,
        (SELECT COUNT(*) FROM grade_items WHERE user_id = ?1 AND id = ?2) AS existing,
        (SELECT COUNT(*) FROM grade_items
          WHERE user_id = ?1 AND id <> ?2 AND subject = ?3 AND kind = ?4 AND term = ?5) AS twins,
        (SELECT COUNT(*) FROM entries WHERE user_id = ?1 AND id = ?6) AS entry,
        (SELECT COUNT(*) FROM grade_items WHERE user_id = ?1 AND id <> ?2 AND entry_id = ?6) AS entryGraded`
  ).bind(userId, item.id, item.subject, item.kind, item.term, item.entryId).first();
  if (!counts?.existing && (counts?.total ?? 0) >= MAX_GRADE_ITEMS) {
    throw new GradesError(`Has llegado al m\xE1ximo de ${MAX_GRADE_ITEMS} notas. Borra alguna para a\xF1adir m\xE1s.`);
  }
  if (item.kind !== "nota" && (counts?.twins ?? 0) > 0) {
    throw new GradesError("Ya tienes esa recuperaci\xF3n. Ed\xEDtala en vez de a\xF1adir otra.");
  }
  if (item.entryId && !counts?.entry) {
    throw new GradesError("Ese examen ya no est\xE1 en la Agenda.");
  }
  if (item.entryId && (counts?.entryGraded ?? 0) > 0) {
    throw new GradesError("Ese examen ya tiene nota. Ed\xEDtala en Notas.");
  }
  await db2.prepare(
    `INSERT INTO grade_items (user_id, id, subject, kind, term, category, title, date, mark, weight, entry_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         subject = excluded.subject, kind = excluded.kind, term = excluded.term,
         category = excluded.category, title = excluded.title, date = excluded.date,
         mark = excluded.mark, weight = excluded.weight, entry_id = excluded.entry_id,
         updated_at = excluded.updated_at`
  ).bind(
    userId,
    item.id,
    item.subject,
    item.kind,
    item.term,
    item.category,
    item.title,
    item.date,
    item.mark,
    item.weight,
    item.entryId,
    (/* @__PURE__ */ new Date()).toISOString()
  ).run();
  return { saved: true };
}
async function deleteItem(db2, userId, input) {
  const id2 = uuidSchema.parse(input);
  await db2.prepare("DELETE FROM grade_items WHERE user_id = ? AND id = ?").bind(userId, id2).run();
  return { deleted: true };
}
async function saveSubject(db2, userId, subjectInput, configInput) {
  const subject = subjectSchema.parse(subjectInput);
  const custom2 = isCustomSubject(subject);
  const parsed = subjectConfigSchema.parse(configInput);
  const config = { ...parsed, name: custom2 ? parsed.name : "" };
  if (parseStoredConfig(subject, JSON.stringify(config)) === null) {
    throw new GradesError(custom2 ? "Ponle nombre a la asignatura." : "Esa asignatura no existe.");
  }
  if (custom2) {
    const counts = await db2.prepare(
      `SELECT
          (SELECT COUNT(*) FROM subject_grading WHERE user_id = ?1 AND subject LIKE ?3) AS customs,
          (SELECT COUNT(*) FROM subject_grading WHERE user_id = ?1 AND subject = ?2) AS existing`
    ).bind(userId, subject, CUSTOM_SUBJECT_PREFIX + "%").first();
    if (!counts?.existing && (counts?.customs ?? 0) >= MAX_CUSTOM_SUBJECTS) {
      throw new GradesError(`Puedes tener como mucho ${MAX_CUSTOM_SUBJECTS} asignaturas propias.`);
    }
  }
  const used = await db2.prepare("SELECT DISTINCT category FROM grade_items WHERE user_id = ? AND subject = ? AND kind = 'nota'").bind(userId, subject).all();
  const kept = new Set(config.categories.map((category) => category.id));
  if (used.results.some((row) => !kept.has(row.category))) {
    throw new GradesError("No puedes quitar una categor\xEDa que ya tiene notas. P\xE1salas antes a otra categor\xEDa o b\xF3rralas.");
  }
  await db2.prepare(
    `INSERT INTO subject_grading (user_id, subject, config, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, subject) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`
  ).bind(userId, subject, JSON.stringify(config), (/* @__PURE__ */ new Date()).toISOString()).run();
  return { saved: true };
}
async function deleteSubject(db2, userId, input) {
  const subject = subjectSchema.parse(input);
  if (!isCustomSubject(subject)) {
    throw new GradesError("Las asignaturas de la PAU se quitan desde Ajustes.");
  }
  await db2.batch([
    db2.prepare("DELETE FROM grade_items WHERE user_id = ? AND subject = ?").bind(userId, subject),
    db2.prepare("DELETE FROM subject_grading WHERE user_id = ? AND subject = ?").bind(userId, subject)
  ]);
  return { deleted: true };
}
async function saveFirstYear(db2, userId, input) {
  const value = firstYearSchema.parse(input);
  if (value.mean === null && value.subjects === null) {
    await db2.prepare("DELETE FROM settings WHERE user_id = ? AND key = ?").bind(userId, FIRST_YEAR_KEY).run();
  } else {
    await db2.prepare("INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value").bind(userId, FIRST_YEAR_KEY, JSON.stringify(value)).run();
  }
  return { saved: true };
}
async function dismissAlert(db2, userId, input) {
  const key = dismissedKeySchema.parse(input);
  const stored = await db2.prepare("SELECT value FROM settings WHERE user_id = ? AND key = ?").bind(userId, DISMISSED_KEY).first("value");
  const current = parseStoredGrades({ items: [], configs: [], firstYear: null, dismissed: stored }).dismissed;
  await db2.prepare("INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value").bind(userId, DISMISSED_KEY, JSON.stringify(addDismissed(current, key))).run();
  return { saved: true };
}

// src/lib/planner.ts
var day = external_exports.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "Fecha inv\xE1lida");
var time = external_exports.string().regex(/^(|([01]\d|2[0-3]):[0-5]\d)$/);
var entrySchema = external_exports.object({ id: external_exports.string().min(1).max(180).optional(), title: external_exports.string().trim().min(1).max(180), subject: external_exports.enum(subjectIds).default("general"), date: day, start: time.default(""), end: time.default(""), endDate: external_exports.union([day, external_exports.literal("")]).default(""), notes: external_exports.string().max(4e3).default(""), kind: external_exports.enum(["study", "exam", "task", "personal"]).default("study") }).refine((e) => !e.start && !e.end || !!e.start && !!e.end && e.end > e.start, "Indica inicio y final; el final debe ser posterior.").refine((e) => !e.endDate || e.endDate >= e.date, "La fecha final no puede ser anterior.");
function db() {
  if (!env.DB) throw new Error("Almacenamiento no disponible. Int\xE9ntalo de nuevo.");
  return env.DB;
}
async function readWorkspace(userId) {
  const [tasks, records, config, grades] = await Promise.all([
    db().prepare("SELECT id,title,subject,date,start,end,end_date AS endDate,notes,kind,status,source,external_id AS externalId,updated_at AS updatedAt FROM entries WHERE user_id=? ORDER BY date,start").bind(userId).all(),
    db().prepare("SELECT id,status FROM progress WHERE user_id=?").bind(userId).all(),
    // Las filas antiguas "grade:*" se quedan en settings, pero la app ya no las lee.
    db().prepare("SELECT key,value FROM settings WHERE user_id=? AND key NOT LIKE 'grade:%'").bind(userId).all(),
    // Si fallan las notas, el resto del espacio se carga igual y Notas muestra un aviso.
    readGrades(db(), userId).catch((e) => {
      console.error("Notas: no se pudieron leer", e);
      return null;
    })
  ]);
  return { entries: tasks.results, progress: Object.fromEntries(records.results.map((r) => [r.id, r.status])), settings: Object.fromEntries(config.results.map((r) => [r.key, r.value])), grades };
}
function entryStatement(userId, e, id2, source = "web", externalId = "") {
  return db().prepare(`INSERT INTO entries (user_id,id,title,subject,date,start,end,end_date,notes,kind,status,source,external_id,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'pending',?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET title=excluded.title,subject=excluded.subject,date=excluded.date,start=excluded.start,end=excluded.end,end_date=excluded.end_date,notes=excluded.notes,kind=excluded.kind,source=excluded.source,external_id=excluded.external_id,updated_at=excluded.updated_at`).bind(userId, id2, e.title, e.subject, e.date, e.start, e.end, e.endDate, e.notes, e.kind, source, externalId, (/* @__PURE__ */ new Date()).toISOString());
}
async function saveEntry(userId, input) {
  const e = entrySchema.parse(input);
  const id2 = e.id || crypto.randomUUID();
  await entryStatement(userId, e, id2).run();
  return id2;
}
async function statusEntry(userId, input) {
  const a = external_exports.object({ id: external_exports.string().max(180), status: external_exports.enum(["pending", "done"]) }).parse(input);
  const r = await db().prepare("UPDATE entries SET status=?,updated_at=? WHERE user_id=? AND id=?").bind(a.status, (/* @__PURE__ */ new Date()).toISOString(), userId, a.id).run();
  if (!r.meta.changes) throw new Error("No se encontr\xF3 la tarea.");
  return a;
}
async function setProgress(userId, input) {
  const a = external_exports.object({ id: external_exports.string().min(1).max(200), status: external_exports.enum(["pending", "done", "review", "saved"]) }).parse(input);
  await db().prepare("INSERT INTO progress (user_id,id,status,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at").bind(userId, a.id, a.status, (/* @__PURE__ */ new Date()).toISOString()).run();
  return a;
}
async function saveBachTrack(userId, input) {
  const value = external_exports.union([external_exports.enum(bachTracks), external_exports.literal("skipped")]).parse(input);
  await db().prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'bach_track',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value").bind(userId, value).run();
  return { bachTrack: value };
}
async function saveTheme(userId, input) {
  const value = external_exports.enum(themes).parse(input);
  await db().prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'theme',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value").bind(userId, value).run();
  return { theme: value };
}
async function savePauScenario(userId, input) {
  const value = JSON.stringify(scenarioSchema.parse(input));
  await db().prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'pau_scenario',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value").bind(userId, value).run();
  return { saved: true };
}

// src/app/api/workspace/route.ts
var reply = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
async function GET(userId) {
  const u = userId ? { userId } : null;
  if (!u) return reply({ error: "Inicia sesi\xF3n para cargar tu espacio." }, 401);
  try {
    return reply(await readWorkspace(u.userId));
  } catch {
    return reply({ error: "No se pudo cargar tu espacio. Tus datos no se han cambiado." }, 503);
  }
}
async function POST(req, userId) {
  const u = userId ? { userId } : null;
  if (!u) return reply({ error: "Inicia sesi\xF3n para guardar." }, 401);
  if (req.headers.get("origin") !== new URL(req.url).origin) return reply({ error: "Origen no autorizado" }, 403);
  try {
    if (Number(req.headers.get("content-length") || 0) > 3e4) return reply({ error: "Solicitud demasiado grande" }, 413);
    const body = await req.json();
    if (body.action === "subject_preferences") {
      const track = external_exports.union([external_exports.enum(bachTracks), external_exports.literal("skipped")]).parse(body.track);
      const ids = external_exports.array(external_exports.enum(subjectIds).refine((id2) => id2 !== "general")).min(1).max(subjectIds.length - 1).parse(body.ids);
      const stmt = "INSERT INTO settings(user_id,key,value) VALUES (?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value";
      await db().batch([["bach_track", track], ["selected_subjects", JSON.stringify([...new Set(ids)])]].map(([key, value]) => db().prepare(stmt).bind(u.userId, key, value)));
      return reply({ saved: true });
    }
    if (isGradesAction(body.action)) return reply(await gradesAction(db(), u.userId, body));
    if (body.action === "save") return reply({ id: await saveEntry(u.userId, body.entry) });
    if (body.action === "status") return reply(await statusEntry(u.userId, body));
    if (body.action === "progress") return reply(await setProgress(u.userId, body));
    if (body.action === "bach_track") return reply(await saveBachTrack(u.userId, body.value));
    if (body.action === "pau_scenario") return reply(await savePauScenario(u.userId, body.value));
    if (body.action === "theme") return reply(await saveTheme(u.userId, body.value));
    if (body.action === "delete") {
      const id2 = external_exports.string().min(1).max(180).parse(body.id);
      await db().batch([db().prepare("DELETE FROM entries WHERE user_id=? AND id=?").bind(u.userId, id2), db().prepare("UPDATE grade_items SET entry_id='' WHERE user_id=? AND entry_id=?").bind(u.userId, id2)]);
      return reply({ deleted: true });
    }
    return reply({ error: "Acci\xF3n no admitida" }, 400);
  } catch (e) {
    return reply({ error: e instanceof GradesError ? e.message : e instanceof external_exports.ZodError ? e.issues[0]?.message : "No se pudo guardar. Comprueba la conexi\xF3n y vuelve a intentarlo." }, 400);
  }
}

// schema.sql
var schema_default = "CREATE TABLE IF NOT EXISTS `entries` (\n	`id` text NOT NULL,\n	`user_id` text NOT NULL,\n	`title` text NOT NULL,\n	`subject` text NOT NULL,\n	`date` text NOT NULL,\n	`start` text DEFAULT '' NOT NULL,\n	`end` text DEFAULT '' NOT NULL,\n	`end_date` text DEFAULT '' NOT NULL,\n	`notes` text DEFAULT '' NOT NULL,\n	`kind` text DEFAULT 'study' NOT NULL,\n	`status` text DEFAULT 'pending' NOT NULL,\n	`source` text DEFAULT 'web' NOT NULL,\n	`external_id` text DEFAULT '' NOT NULL,\n	`updated_at` text NOT NULL,\n	PRIMARY KEY(`user_id`, `id`)\n);\n--> statement-breakpoint\nCREATE TABLE IF NOT EXISTS `progress` (\n	`user_id` text NOT NULL,\n	`id` text NOT NULL,\n	`status` text NOT NULL,\n	`updated_at` text NOT NULL,\n	PRIMARY KEY(`user_id`, `id`)\n);\n--> statement-breakpoint\nCREATE TABLE IF NOT EXISTS `settings` (\n	`user_id` text NOT NULL,\n	`key` text NOT NULL,\n	`value` text NOT NULL,\n	PRIMARY KEY(`user_id`, `key`)\n);\nCREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);\nCREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);\n-- Notas: cada nota o recuperaci\xF3n es una fila. kind: nota, recuperacion_trimestre o\n-- recuperacion_final (esta con term = 0). entry_id enlaza la nota con un examen de la\n-- Agenda (id de entries); vac\xEDo si no est\xE1 enlazada. Al borrar el examen, la nota se\n-- queda y solo se vac\xEDa entry_id.\nCREATE TABLE IF NOT EXISTS grade_items (\n	user_id TEXT NOT NULL,\n	id TEXT NOT NULL,\n	subject TEXT NOT NULL,\n	kind TEXT DEFAULT 'nota' NOT NULL,\n	term INTEGER NOT NULL,\n	category TEXT DEFAULT '' NOT NULL,\n	title TEXT NOT NULL,\n	date TEXT NOT NULL,\n	mark REAL NOT NULL,\n	weight REAL DEFAULT 1 NOT NULL,\n	entry_id TEXT DEFAULT '' NOT NULL,\n	updated_at TEXT NOT NULL,\n	PRIMARY KEY(user_id, id)\n);\n-- Notas: configuraci\xF3n de cada asignatura (categor\xEDas, modo, recuperaciones,\n-- objetivos) en JSON validado con zod. Las asignaturas propias (id \"propia-<uuid>\")\n-- existen porque tienen fila aqu\xED.\nCREATE TABLE IF NOT EXISTS subject_grading (\n	user_id TEXT NOT NULL,\n	subject TEXT NOT NULL,\n	config TEXT NOT NULL,\n	updated_at TEXT NOT NULL,\n	PRIMARY KEY(user_id, subject)\n);\n-- Migraciones que no se pueden repetir (ALTER\u2026): el Worker apunta aqu\xED las que ya ha\n-- aplicado. Ver src/lib/migrations.ts. Este archivo solo puede tener CREATE \u2026 IF NOT EXISTS.\nCREATE TABLE IF NOT EXISTS migrations (\n	id TEXT PRIMARY KEY,\n	applied_at TEXT NOT NULL\n);\n-- IA: uso por d\xEDa (UTC, como el contador de neuronas de Workers AI). Una fila por alumno\n-- y d\xEDa; la fila con user_id '*' es el total del d\xEDa. neurons es una estimaci\xF3n.\nCREATE TABLE IF NOT EXISTS ai_usage (\n	user_id TEXT NOT NULL,\n	day TEXT NOT NULL,\n	messages INTEGER DEFAULT 0 NOT NULL,\n	neurons REAL DEFAULT 0 NOT NULL,\n	PRIMARY KEY(user_id, day)\n);\n-- IA: conversaciones del apartado Pregunta y sus mensajes (role: user o assistant).\nCREATE TABLE IF NOT EXISTS ai_conversations (\n	user_id TEXT NOT NULL,\n	id TEXT NOT NULL,\n	title TEXT NOT NULL,\n	created_at TEXT NOT NULL,\n	updated_at TEXT NOT NULL,\n	PRIMARY KEY(user_id, id)\n);\nCREATE TABLE IF NOT EXISTS ai_messages (\n	user_id TEXT NOT NULL,\n	conversation_id TEXT NOT NULL,\n	seq INTEGER NOT NULL,\n	role TEXT NOT NULL,\n	content TEXT NOT NULL,\n	created_at TEXT NOT NULL,\n	PRIMARY KEY(user_id, conversation_id, seq)\n);\n";

// src/lib/migrations.ts
var MIGRATIONS = [];
function schemaStatements(sql) {
  return sql.split("\n").map((line) => line.replace(/--.*$/, "")).join("\n").split(";").map((statement) => statement.trim().replace(/\s+/g, " ")).filter(Boolean);
}
function isIdempotent(statement) {
  return /^CREATE (TABLE|(UNIQUE )?INDEX|TRIGGER|VIEW) IF NOT EXISTS /i.test(statement);
}
async function migrate(db2, schema, migrations = MIGRATIONS) {
  const statements = schemaStatements(schema);
  const unsafe = statements.find((statement) => !isIdempotent(statement));
  if (unsafe) throw new Error("schema.sql solo puede tener CREATE \u2026 IF NOT EXISTS: " + unsafe.slice(0, 80));
  await db2.batch(statements.map((statement) => db2.prepare(statement)));
  if (!migrations.length) return;
  const applied = async () => new Set((await db2.prepare("SELECT id FROM migrations").all()).results.map((row) => row.id));
  const done = await applied();
  for (const migration of migrations) {
    if (done.has(migration.id)) continue;
    try {
      await db2.batch([
        db2.prepare("INSERT INTO migrations (id, applied_at) VALUES (?, ?)").bind(migration.id, (/* @__PURE__ */ new Date()).toISOString()),
        ...migration.statements.map((statement) => db2.prepare(statement))
      ]);
    } catch (error) {
      if (!(await applied()).has(migration.id)) throw error;
    }
  }
}
var ready;
function ensureSchema(db2, schema) {
  ready ??= migrate(db2, schema).catch((error) => {
    ready = void 0;
    throw error;
  });
  return ready;
}

// src/lib/ai/config.ts
var gemma4 = {
  id: "@cf/google/gemma-4-26b-a4b-it",
  // Sin razonamiento interno: responde antes y gasta menos.
  options: { chat_template_kwargs: { enable_thinking: false } },
  // 0,10 $ y 0,30 $ por millón de tokens.
  neuronsPerMillion: { input: 9091, output: 27273 }
};
var AI_MODELS = { text: gemma4, vision: gemma4 };
var AI_LIMITS = {
  /** Mensajes al día por alumno (cada respuesta de la IA cuenta uno). */
  studentDailyMessages: 15,
  /** Tope de neuronas al día para toda la app. El plan gratuito de Workers AI da 10.000. */
  globalDailyNeurons: 9e3,
  /** Neuronas que se apartan al empezar cada respuesta; al terminar se ajustan a lo gastado. */
  reserveNeurons: 40,
  /** Tokens máximos de cada respuesta. */
  maxOutputTokens: { explain: 1400, hint: 450, ask: 900, chat: 900 },
  /** Conversaciones guardadas por alumno en Pregunta. */
  conversationsPerStudent: 30,
  /** Mensajes (del alumno y de la IA) por conversación. */
  messagesPerConversation: 40,
  /** Caracteres de cada mensaje del alumno. */
  messageChars: 2e3,
  /** Mensajes anteriores que se le mandan a la IA en cada pregunta. */
  historyMessages: 12,
  /** Imágenes como mucho por ejercicio (enunciado, solución y criterios). */
  exerciseImages: 4,
  /** Caracteres como mucho de cada texto de contexto (enunciado, solución, criterios). */
  contextChars: 7e3,
  /** Fotos en Pregunta (una por mensaje). La foto no se guarda: en el historial queda una descripción breve. */
  photo: {
    /** Preguntas del límite diario que gasta un mensaje con foto. */
    cost: 2,
    /** El navegador la reduce a este lado máximo (px) y la pasa a JPEG con esta calidad. */
    maxSide: 1600,
    quality: 0.8,
    /** Tamaño máximo de la foto en la petición (data URL en base64, unos 750 KB de JPEG). El resto de la petición sigue con 30 KB. */
    maxChars: 1e6,
    /** Tokens de la descripción breve que se guarda en el historial. */
    describeTokens: 60
  }
};

// src/lib/ai/chat-store.ts
var ChatError = class extends Error {
};
async function listConversations(db2, userId) {
  const rows = await db2.prepare("SELECT id, title, updated_at AS updatedAt FROM ai_conversations WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC").bind(userId).all();
  return rows.results;
}
async function messages(db2, userId, id2) {
  const rows = await db2.prepare("SELECT seq, role, content FROM ai_messages WHERE user_id = ? AND conversation_id = ? ORDER BY seq").bind(userId, id2).all();
  return rows.results;
}
async function readConversation(db2, userId, id2) {
  const conversation = await db2.prepare("SELECT id, title FROM ai_conversations WHERE user_id = ? AND id = ?").bind(userId, id2).first();
  if (!conversation) return null;
  return { ...conversation, messages: (await messages(db2, userId, id2)).map(({ role, content }) => ({ role, content })) };
}
function titleOf(message) {
  const line = message.replace(/\s+/g, " ").trim();
  if (line.length <= 60) return line;
  return line.slice(0, 60).replace(/\s+\S*$/, "") + "\u2026";
}
async function startTurn(db2, userId, conversationId, message, now = /* @__PURE__ */ new Date(), limits = AI_LIMITS, newTitle = titleOf(message)) {
  const time2 = now.toISOString();
  let id2 = conversationId;
  let title;
  let history = [];
  if (id2) {
    const existing = await db2.prepare("SELECT title FROM ai_conversations WHERE user_id = ? AND id = ?").bind(userId, id2).first("title");
    if (!existing) throw new ChatError("Esa conversaci\xF3n ya no existe.");
    title = existing;
    history = await messages(db2, userId, id2);
    if (history.length + 2 > limits.messagesPerConversation) throw new ChatError("Esta conversaci\xF3n ya es muy larga. Empieza otra.");
  } else {
    const count = await db2.prepare("SELECT COUNT(*) AS n FROM ai_conversations WHERE user_id = ?").bind(userId).first("n") ?? 0;
    if (count >= limits.conversationsPerStudent) {
      throw new ChatError(`Tienes ${count} conversaciones guardadas. Borra alguna para empezar otra.`);
    }
    id2 = crypto.randomUUID();
    title = newTitle;
    await db2.prepare("INSERT INTO ai_conversations (user_id, id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(userId, id2, title, time2, time2).run();
  }
  const seq = (history.at(-1)?.seq ?? 0) + 1;
  await db2.batch([
    db2.prepare("INSERT INTO ai_messages (user_id, conversation_id, seq, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(userId, id2, seq, "user", message.trim(), time2),
    db2.prepare("UPDATE ai_conversations SET updated_at = ? WHERE user_id = ? AND id = ?").bind(time2, userId, id2)
  ]);
  return { conversationId: id2, title, created: !conversationId, seq, history: history.map(({ role, content }) => ({ role, content })) };
}
async function saveAnswer(db2, userId, conversationId, content, now = /* @__PURE__ */ new Date()) {
  const time2 = now.toISOString();
  await db2.batch([
    db2.prepare(
      `INSERT INTO ai_messages (user_id, conversation_id, seq, role, content, created_at)
SELECT ?, ?, next, 'assistant', ?, ? FROM (SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM ai_messages WHERE user_id = ? AND conversation_id = ?)
WHERE EXISTS (SELECT 1 FROM ai_conversations WHERE user_id = ? AND id = ?)`
    ).bind(userId, conversationId, content, time2, userId, conversationId, userId, conversationId),
    db2.prepare("UPDATE ai_conversations SET updated_at = ? WHERE user_id = ? AND id = ?").bind(time2, userId, conversationId)
  ]);
}
async function updateQuestion(db2, userId, turn2, content, title) {
  const statements = [
    db2.prepare("UPDATE ai_messages SET content = ? WHERE user_id = ? AND conversation_id = ? AND seq = ?").bind(content, userId, turn2.conversationId, turn2.seq)
  ];
  if (title) statements.push(db2.prepare("UPDATE ai_conversations SET title = ? WHERE user_id = ? AND id = ?").bind(title, userId, turn2.conversationId));
  await db2.batch(statements);
}
async function undoTurn(db2, userId, turn2) {
  if (turn2.created) return deleteConversation(db2, userId, turn2.conversationId);
  await db2.prepare("DELETE FROM ai_messages WHERE user_id = ? AND conversation_id = ? AND seq = ?").bind(userId, turn2.conversationId, turn2.seq).run();
}
async function deleteConversation(db2, userId, id2) {
  await db2.batch([
    db2.prepare("DELETE FROM ai_messages WHERE user_id = ? AND conversation_id = ?").bind(userId, id2),
    db2.prepare("DELETE FROM ai_conversations WHERE user_id = ? AND id = ?").bind(userId, id2)
  ]);
}
async function deleteAllConversations(db2, userId) {
  await db2.batch([db2.prepare("DELETE FROM ai_messages WHERE user_id = ?").bind(userId), db2.prepare("DELETE FROM ai_conversations WHERE user_id = ?").bind(userId)]);
}

// src/lib/pau-model.ts
var PAU_DATA_VERSION = 1;
var PAU_DATA_PATH = "/pau-data";
var pauSubjectFile = (subject) => `${PAU_DATA_PATH}/${subject}.json`;
var PAU_CALLS = ["ordinaria", "extraordinaria"];
var PAU_VARIANTS = ["titular", "suplente", "reserva", "incidencias", "incompatibilidad", "modelo"];
var PAU_PHASES = ["acceso", "admision"];
var PAU_CUTS = ["ejercicio", "bloque", "pagina"];
var PAU_STATEMENT_ORIGINS = ["literal", "resumen", "automatica"];
var PAU_KEYS = ["reading", "grammar"];
var text = external_exports.string().min(1);
var fileRef = external_exports.string().regex(/^(\/|https:\/\/)\S+$/, "Ruta o enlace no v\xE1lido");
var localFile = external_exports.string().regex(/^\/\S+$/, "Ruta local no v\xE1lida");
var link = external_exports.string().regex(/^https:\/\/\S+$/, "Enlace no v\xE1lido");
var id = external_exports.string().regex(/^[^\s].{0,198}[^\s]$/, "Id no v\xE1lido");
var pauAnswerKeySchema = external_exports.object({
  answers: external_exports.record(external_exports.string(), text),
  url: fileRef
}).strict();
var pauExamSchema = external_exports.object({
  id,
  subject: text,
  year: external_exports.number().int().min(2e3).max(2100),
  /** Convocatoria tal como se publicó (es lo que ve el alumno). */
  session: text,
  call: external_exports.enum(PAU_CALLS).optional(),
  variant: external_exports.enum(PAU_VARIANTS).optional(),
  phase: external_exports.enum(PAU_PHASES).optional(),
  /** PDF del examen completo. */
  pdf: fileRef,
  /** PDF de los criterios oficiales de corrección. */
  criteria: fileRef.optional(),
  /** Texto sacado del PDF del examen (.txt al lado del PDF). Lo usa la IA. */
  text: localFile.optional(),
  /** Texto sacado del PDF de los criterios. Lo usa la IA. */
  criteriaText: localFile.optional(),
  /** Procedencia: página donde se publica y, si se sabe, el archivo concreto. */
  source: external_exports.object({
    page: link,
    file: link.optional(),
    member: text.optional(),
    verifiedAt: external_exports.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
  }).strict(),
  /** Temas del examen según el archivo oficial. */
  topics: external_exports.array(text).optional(),
  keys: external_exports.object({ reading: pauAnswerKeySchema.optional(), grammar: pauAnswerKeySchema.optional() }).strict().optional(),
  /** Solucionario externo de la convocatoria. */
  solvedLink: link.optional(),
  /** Soluciones por ejercicio en EducaIA. */
  educaiaLink: link.optional()
}).strict();
var pauSolutionSchema = external_exports.object({
  /** Resultado. Puede estar vacío si solo hay pasos. */
  text: external_exports.string(),
  steps: external_exports.array(text),
  images: external_exports.array(external_exports.object({ src: localFile, alt: text }).strict()).optional(),
  /** PDF con la figura resuelta (Dibujo). */
  pdf: fileRef.optional(),
  /** Quién la ha hecho: «IA», «Clave oficial de Andalucía», una academia… */
  source: text,
  review: external_exports.string(),
  /** Solución original completa. */
  link: fileRef.optional()
}).strict();
var pauExerciseSchema = external_exports.object({
  /** Id estable: la tabla progress guarda el avance con él. */
  id,
  examId: id,
  subject: text,
  year: external_exports.number().int().min(2e3).max(2100),
  session: text,
  /** Número tal como sale en el examen: «Ejercicio 3», «A.1», «Bloque B», «Página 2»… */
  number: text,
  /** Bloque u opción, si el número lo indica («A», «B», «I»…). */
  block: text.optional(),
  topics: external_exports.array(text),
  /** Los temas se pusieron buscando palabras del enunciado: conviene revisarlos. */
  topicsAuto: external_exports.literal(true).optional(),
  cut: external_exports.enum(PAU_CUTS),
  page: external_exports.number().int().positive().optional(),
  /** Enlace al original (PDF, normalmente con #page=N). */
  original: fileRef,
  /** Recortes del enunciado. */
  images: external_exports.array(localFile),
  /** Enunciado en PDF (láminas de Dibujo). */
  pdf: fileRef.optional(),
  /** Aviso para consultar un texto o mapa que está en el original. */
  context: text.optional(),
  statement: external_exports.object({ text, origin: external_exports.enum(PAU_STATEMENT_ORIGINS) }).strict().optional(),
  /** Puntuación máxima, si se sabe. */
  points: external_exports.number().positive().max(10).optional(),
  solution: pauSolutionSchema.optional(),
  /** Recortes de los criterios oficiales de corrección de este ejercicio. */
  criteriaImages: external_exports.array(localFile).optional(),
  /** Este ejercicio se corrige con la clave oficial de inglés de su examen. */
  officialKey: external_exports.enum(PAU_KEYS).optional(),
  /** Solución externa de este ejercicio. */
  solvedLink: link.optional(),
  /** Solución revisada para la app: sale primero en las listas por tema. */
  featured: external_exports.literal(true).optional()
}).strict();
var pauSubjectDataSchema = external_exports.object({
  version: external_exports.literal(PAU_DATA_VERSION),
  subject: text,
  exams: external_exports.array(pauExamSchema),
  exercises: external_exports.array(pauExerciseSchema)
}).strict();
var pauSubjectSummarySchema = external_exports.object({
  subject: text,
  file: external_exports.string().regex(/^\/pau-data\/[\w-]+\.json$/),
  exams: external_exports.number().int().nonnegative(),
  exercises: external_exports.number().int().nonnegative(),
  years: external_exports.tuple([external_exports.number().int(), external_exports.number().int()]),
  topics: external_exports.array(text)
}).strict();
var pauIndexSchema = external_exports.object({
  version: external_exports.literal(PAU_DATA_VERSION),
  subjects: external_exports.array(pauSubjectSummarySchema)
}).strict();

// src/lib/ai/exercise.ts
var IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
var MAX_IMAGE_BYTES = 15e5;
var OFFICIAL_SOURCE = /oficial|comisi[oó]n/i;
var cache = /* @__PURE__ */ new Map();
function subjectData(assets, subject) {
  let data = cache.get(subject);
  if (!data) {
    data = assets(pauSubjectFile(subject)).then(async (response) => {
      if (!response.ok) throw new Error(`No se pudo leer ${pauSubjectFile(subject)} (${response.status})`);
      return await response.json();
    });
    data.catch(() => cache.delete(subject));
    cache.set(subject, data);
  }
  return data;
}
function base64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary);
}
async function image(assets, path, kind) {
  try {
    const response = await assets(path);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
    return { kind, url: `data:${IMAGE_TYPES[extension(path)]};base64,${base64(bytes)}` };
  } catch {
    return null;
  }
}
async function text2(assets, path) {
  if (!path) return void 0;
  try {
    const response = await assets(path);
    const body = response.ok ? (await response.text()).trim() : "";
    return body || void 0;
  } catch {
    return void 0;
  }
}
var extension = (path) => path.split(".").pop().toLowerCase();
function imagePaths(exercise2) {
  return [
    ...exercise2.images.map((path) => ({ path, kind: "enunciado" })),
    ...(exercise2.solution?.images ?? []).map((image2) => ({ path: image2.src, kind: "solucion" })),
    ...(exercise2.criteriaImages ?? []).map((path) => ({ path, kind: "criterios" }))
  ].filter(({ path }) => extension(path) in IMAGE_TYPES).slice(0, AI_LIMITS.exerciseImages);
}
function officialKey(exercise2, exam) {
  const key = exercise2.officialKey && exam.keys?.[exercise2.officialKey];
  if (!key) return void 0;
  return Object.entries(key.answers).map(([question2, answer]) => `${question2}: ${answer}`).join("\n");
}
var isSubject = (subject) => subject !== "general" && subjectIds.includes(subject);
async function loadExerciseContext(assets, subject, exerciseId) {
  if (!isSubject(subject)) return null;
  const data = await subjectData(assets, subject);
  const exercise2 = data?.exercises.find((e) => e.id === exerciseId);
  const exam = exercise2 && data.exams.find((e) => e.id === exercise2.examId);
  if (!exercise2 || !exam) return null;
  const [images, examText, criteriaText] = await Promise.all([
    Promise.all(imagePaths(exercise2).map(({ path, kind }) => image(assets, path, kind))),
    text2(assets, exam.text),
    text2(assets, exam.criteriaText)
  ]);
  const solution = exercise2.solution;
  return {
    subjectName: subjects[subject],
    year: exercise2.year,
    session: exercise2.session,
    number: exercise2.number,
    wholePage: exercise2.cut !== "ejercicio",
    statement: exercise2.statement,
    examText,
    solution: solution && {
      text: solution.text,
      steps: solution.steps,
      source: solution.source,
      official: OFFICIAL_SOURCE.test(solution.source)
    },
    officialKey: officialKey(exercise2, exam),
    criteriaText,
    images: images.filter((image2) => image2 !== null)
  };
}

// src/lib/ai/photo.ts
var NOTE = /^\[Foto(?:: ([^\n\]]*))?\](?:\n\n|$)/;
var JPEG_PREFIX = "data:image/jpeg;base64,";
function isJpegDataUrl(url) {
  if (!url.startsWith(JPEG_PREFIX)) return false;
  const data = url.slice(JPEG_PREFIX.length);
  if (!data.length || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  const head = atob(data.slice(0, 4));
  return head.charCodeAt(0) === 255 && head.charCodeAt(1) === 216 && head.charCodeAt(2) === 255;
}
function cleanDescription(text3) {
  const line = text3.replace(/[*_`#[\]]/g, "").replace(/\s+/g, " ").trim().replace(/\.$/, "");
  if (!line) return null;
  if (line.length <= 160) return line;
  return line.slice(0, 160).replace(/\s+\S*$/, "") + "\u2026";
}
function withPhoto(message, description) {
  const note = description ? `[Foto: ${description}]` : "[Foto]";
  return message.trim() ? `${note}

${message.trim()}` : note;
}
function splitPhoto(content) {
  const match = NOTE.exec(content);
  if (!match) return { photo: null, text: content };
  return { photo: match[1] ?? "", text: content.slice(match[0].length) };
}

// src/lib/ai/shared.ts
var MODE_TEXT = {
  explain: "Expl\xEDcame este ejercicio paso a paso.",
  hint: "Quiero intentarlo yo: dame solo una pista para empezar, sin la soluci\xF3n ni los resultados."
};
var LIMIT_MESSAGES = {
  student: "Has usado tus preguntas de hoy. Vuelve ma\xF1ana.",
  photo: "Una foto cuenta como 2 preguntas y hoy te queda 1. Escribe tu duda sin foto o vuelve ma\xF1ana.",
  global: "Hoy ya se han hecho muchas preguntas en Norte y la IA necesita descansar. Vuelve ma\xF1ana."
};

// src/lib/ai/prompts.ts
var SYSTEM_PROMPT = `Eres el tutor de Norte Student, una app para estudiantes de 2.\xBA de Bachillerato en Andaluc\xEDa que preparan la PAU.

C\xF3mo hablas:
- En espa\xF1ol de Espa\xF1a, tratando al alumno de t\xFA.
- Claro y paso a paso, con frases cortas. Ve al grano.
- Usa listas y **negritas** cuando ayuden. Escribe las f\xF3rmulas en LaTeX: $...$ dentro del texto y $$...$$ en su propia l\xEDnea.

C\xF3mo ayudas:
- Si el alumno quiere intentarlo por su cuenta, dale primero pistas y no la soluci\xF3n de golpe.
- No inventes. Si no est\xE1s seguro de algo, dilo y sugiere comprobarlo con su profesor o su libro.
- Solo ayudas con el estudio: asignaturas de Bachillerato, la PAU, organizarse y t\xE9cnicas de estudio. Si te piden otra cosa, di con amabilidad que solo puedes ayudar con el estudio.

Cuidado:
- Muchos alumnos son menores de edad. Nada de contenido inapropiado, violento o sexual, ni consejos peligrosos.
- Si alguien cuenta que est\xE1 muy mal o en peligro, responde con cari\xF1o y an\xEDmale a hablar con un adulto de confianza. En Espa\xF1a puede llamar gratis al 024 y, si es una emergencia, al 112.
- No pidas datos personales (nombre completo, direcci\xF3n, tel\xE9fono, correo, centro\u2026). Si el alumno escribe alguno, no lo repitas.`;
var PHOTO_RULES = `El alumno ha mandado una foto con su mensaje.
- Ay\xFAdale solo con el contenido de estudio que aparece en ella: ejercicios, apuntes, textos, gr\xE1ficas\u2026
- Si en la foto se ven datos personales (nombres, caras, direcciones, tel\xE9fonos, notas de otras personas\u2026), ign\xF3ralos y no los repitas.
- Si no hay contenido de estudio, dilo con amabilidad y p\xEDdele una foto del ejercicio o de sus apuntes.
- Si no se lee bien, p\xEDdele otra foto m\xE1s n\xEDtida y con buena luz.`;
var PHOTO_ALONE = "Ay\xFAdame con lo que aparece en esta foto.";
var DESCRIBE = "Describe en una sola frase corta (m\xE1ximo 15 palabras) el contenido de estudio de esta foto: asignatura, tema y qu\xE9 es (ejercicio, apuntes, texto, gr\xE1fica\u2026). No escribas nombres, caras ni otros datos personales. Si no hay contenido de estudio, escribe solo: Foto sin contenido de estudio.";
var MARKERS = {
  describe: DESCRIBE,
  exercise: "EJERCICIO DE LA PAU DE ANDALUC\xCDA",
  official: "SOLUCI\xD3N OFICIAL",
  reference: "RESOLUCI\xD3N DE REFERENCIA (NO OFICIAL)",
  explain: MODE_TEXT.explain,
  hint: MODE_TEXT.hint
};
var IMAGE_NAMES = {
  enunciado: "enunciado original",
  solucion: "soluci\xF3n",
  criterios: "criterios oficiales de correcci\xF3n"
};
var clip = (text3) => text3.length > AI_LIMITS.contextChars ? text3.slice(0, AI_LIMITS.contextChars) + "\n[\u2026recortado]" : text3.trim();
function hasOfficialSolution(context) {
  return !!context.solution?.official || !!context.officialKey;
}
function exerciseContextText(context) {
  const parts = [
    `${MARKERS.exercise}
Asignatura: ${context.subjectName} \xB7 Examen: ${context.year}, ${context.session} \xB7 ${context.number}`
  ];
  if (context.images.length) {
    parts.push("Im\xE1genes, en este orden: " + context.images.map((image2, i) => `${i + 1}) ${IMAGE_NAMES[image2.kind]}`).join("; ") + ".");
  }
  if (context.wholePage) parts.push("El recorte es una p\xE1gina o un bloque con varias preguntas. Si el alumno no dice cu\xE1l, preg\xFAntale.");
  if (context.statement) {
    const origin = {
      literal: "copia literal",
      resumen: "resumen; manda la imagen",
      automatica: "sacado autom\xE1ticamente del PDF; puede tener fallos en f\xF3rmulas, manda la imagen"
    }[context.statement.origin];
    parts.push(`ENUNCIADO EN TEXTO (${origin}):
${clip(context.statement.text)}`);
  }
  if (context.examText) parts.push(`TEXTO DEL EXAMEN COMPLETO (sacado del PDF):
${clip(context.examText)}`);
  if (context.officialKey) parts.push(`${MARKERS.official} (clave de respuestas del examen):
${clip(context.officialKey)}`);
  if (context.solution) {
    const title = context.solution.official ? `${MARKERS.official} (${context.solution.source})` : `${MARKERS.reference}; origen: ${context.solution.source}`;
    const steps = context.solution.steps.length ? "\nPasos:\n" + context.solution.steps.map((step, i) => `${i + 1}. ${step}`).join("\n") : "";
    parts.push(`${title}:
${clip(context.solution.text + steps)}`);
  }
  if (context.criteriaText) parts.push(`CRITERIOS OFICIALES DE CORRECCI\xD3N (sacados del PDF):
${clip(context.criteriaText)}`);
  const criteria = context.criteriaText || context.images.some((image2) => image2.kind === "criterios");
  const rules = ["C\xF3mo usarlo:"];
  if (hasOfficialSolution(context)) {
    rules.push("- Basa tu explicaci\xF3n en la soluci\xF3n oficial" + (criteria ? " y en los criterios" : "") + ". No resuelvas el ejercicio por tu cuenta ni cambies sus resultados.");
  } else if (context.solution) {
    rules.push("- Este ejercicio no tiene soluci\xF3n oficial. Empieza avis\xE1ndolo en una frase.");
    rules.push("- Ap\xF3yate en la resoluci\xF3n de referencia" + (criteria ? " y en los criterios oficiales" : "") + ", sin cambiar sus resultados. Si ves algo que no cuadra, dilo.");
  } else {
    rules.push("- Este ejercicio no tiene soluci\xF3n oficial. Empieza avis\xE1ndolo en una frase y di que tu explicaci\xF3n puede tener errores y conviene comprobarla.");
    if (criteria) rules.push("- Usa los criterios oficiales para guiarte.");
  }
  rules.push("- Si pide una pista, no des la soluci\xF3n ni los resultados.");
  parts.push(rules.join("\n"));
  return parts.join("\n\n");
}
function trimHistory(history) {
  const recent = history.slice(-AI_LIMITS.historyMessages);
  return recent[0]?.role === "assistant" ? recent.slice(1) : recent;
}
function photoTurn(turn2) {
  const { photo, text: text3 } = splitPhoto(turn2.content);
  if (photo === null || turn2.role !== "user") return turn2;
  const note = `(El alumno mand\xF3 una foto que ya no est\xE1 disponible${photo ? `: ${photo}` : ""}.)`;
  return { role: "user", content: text3 ? `${note}

${text3}` : note };
}
function exerciseMessages(context, history, mode, question2 = "") {
  const ask = mode === "ask" ? question2.trim() : MODE_TEXT[mode];
  const turns = [...trimHistory(history), { role: "user", content: ask }];
  const [first, ...rest] = turns;
  const firstContent = [
    { type: "text", text: exerciseContextText(context) + "\n\nPregunta del alumno:\n" + first.content },
    ...context.images.map((image2) => ({ type: "image_url", image_url: { url: image2.url } }))
  ];
  return [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: firstContent }, ...rest];
}
function chatMessages(profile, history, message, photo) {
  const about = [
    profile.track ? `Modalidad del alumno: ${profile.track}.` : "",
    profile.subjects.length ? `Asignaturas del alumno: ${profile.subjects.join(", ")}.` : ""
  ].filter(Boolean).join("\n");
  let system = SYSTEM_PROMPT + (about ? `

${about}
Tenlo en cuenta en los ejemplos y en c\xF3mo se eval\xFAa en la PAU.` : "");
  if (photo) system += `

${PHOTO_RULES}`;
  const ask = photo ? { role: "user", content: [{ type: "text", text: message.trim() || PHOTO_ALONE }, { type: "image_url", image_url: { url: photo } }] } : { role: "user", content: message.trim() };
  return [{ role: "system", content: system }, ...trimHistory(history).map(photoTurn), ask];
}
function describeMessages(photo) {
  return [{ role: "user", content: [{ type: "text", text: DESCRIBE }, { type: "image_url", image_url: { url: photo } }] }];
}

// src/lib/ai/fake.ts
var textOf = (message) => !message ? "" : typeof message.content === "string" ? message.content : message.content.map((part) => part.type === "text" ? part.text : "").join("\n");
var NOTE2 = "\n\n_Respuesta de prueba: en local la IA no est\xE1 conectada._";
var FAKE_DESCRIPTION = "Ejercicio de derivadas de una funci\xF3n racional";
function fakeAnswer(request) {
  const all = request.messages.map(textOf).join("\n");
  const last = textOf([...request.messages].reverse().find((message) => message.role === "user"));
  const images = request.messages.reduce((n, m) => n + (typeof m.content === "string" ? 0 : m.content.filter((part) => part.type === "image_url").length), 0);
  const seen = `

_He recibido ${images} ${images === 1 ? "imagen" : "im\xE1genes"}._`;
  if (last.includes(MARKERS.describe)) return FAKE_DESCRIPTION + ".";
  if (!all.includes(MARKERS.exercise)) {
    const profile = /Asignaturas del alumno: ([^\n.]+)/.exec(all)?.[1];
    return `Sobre tu pregunta, \xAB${last.trim().slice(0, 80)}\xBB:

1. **Primero**, separa lo que sabes de lo que te piden.
2. **Despu\xE9s**, aplica la idea clave. Por ejemplo, el teorema de Pit\xE1goras: $a^2 + b^2 = c^2$.
3. **Por \xFAltimo**, repasa el resultado:

$$c = \\sqrt{a^2 + b^2}$$` + (profile ? `

Tengo en cuenta tus asignaturas: ${profile}.` : "") + (images ? seen : "") + NOTE2;
  }
  const official = all.includes(MARKERS.official);
  const reference = all.includes(MARKERS.reference);
  const opening = official ? "Me baso en la **soluci\xF3n oficial**." : reference ? "Este ejercicio **no tiene soluci\xF3n oficial**: me apoyo en una resoluci\xF3n de referencia." : "Este ejercicio **no tiene soluci\xF3n oficial** ni de referencia: comprueba lo que te diga.";
  if (last.includes(MARKERS.hint)) {
    return `${opening}

**Pista:** f\xEDjate en qu\xE9 te piden exactamente y en qu\xE9 datos te dan. \xBFQu\xE9 f\xF3rmula los relaciona? Int\xE9ntalo y cu\xE9ntame qu\xE9 te sale.${seen}${NOTE2}`;
  }
  if (last.includes(MARKERS.explain)) {
    return `${opening}

1. **Lee el enunciado** y apunta los datos.
2. **Plantea** el c\xE1lculo. Por ejemplo, si $f(x) = \\dfrac{\\cos x}{2 + \\cos x}$:

$$f'(x) = \\frac{-2\\,\\operatorname{sen} x}{(2 + \\cos x)^2}$$

3. **Comprueba** el resultado con los criterios de correcci\xF3n.` + seen + NOTE2;
  }
  return `Sobre tu duda, \xAB${last.trim().slice(0, 80)}\xBB: vuelve al paso 2 y revisa el signo de cada t\xE9rmino.${NOTE2}`;
}
function fakeProvider({ delayMs = 0 } = {}) {
  return {
    name: "fake",
    async *stream(request) {
      const last = textOf([...request.messages].reverse().find((message) => message.role === "user"));
      if (last.includes("#fallo")) throw new Error("Fallo de prueba");
      const answer = fakeAnswer(request);
      const pieces = answer.match(/\S+\s*|\s+/g) ?? [];
      for (let i = 0; i < pieces.length; i += 3) {
        if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
        yield { type: "text", text: pieces.slice(i, i + 3).join("") };
      }
      const prompt = request.messages.map(textOf).join("").length;
      yield { type: "usage", usage: { promptTokens: Math.ceil(prompt / 4), completionTokens: Math.ceil(answer.length / 4) } };
    }
  };
}

// src/lib/ai/limits.ts
var GLOBAL = "*";
var utcDay = (now) => now.toISOString().slice(0, 10);
var ADD = `INSERT INTO ai_usage (user_id, day, messages, neurons) VALUES (?, ?, ?, ?)
ON CONFLICT(user_id, day) DO UPDATE SET messages = messages + excluded.messages, neurons = neurons + excluded.neurons`;
async function reserve(db2, userId, now = /* @__PURE__ */ new Date(), limits = AI_LIMITS, count = 1) {
  const day2 = utcDay(now);
  const reserved = limits.reserveNeurons * count;
  const student = await db2.prepare(ADD + " WHERE messages + excluded.messages <= ? RETURNING messages").bind(userId, day2, count, reserved, limits.studentDailyMessages).first();
  if (!student) {
    const used = await db2.prepare("SELECT messages FROM ai_usage WHERE user_id = ? AND day = ?").bind(userId, day2).first("messages") ?? 0;
    return { ok: false, reason: used < limits.studentDailyMessages ? "photo" : "student" };
  }
  const global = await db2.prepare(ADD + " WHERE neurons < ? RETURNING neurons").bind(GLOBAL, day2, count, reserved, limits.globalDailyNeurons).first();
  if (!global) {
    await db2.prepare("UPDATE ai_usage SET messages = MAX(0, messages - ?), neurons = MAX(0, neurons - ?) WHERE user_id = ? AND day = ?").bind(count, reserved, userId, day2).run();
    return { ok: false, reason: "global" };
  }
  return { ok: true, remaining: Math.max(0, limits.studentDailyMessages - student.messages), day: day2, reserved, count };
}
async function settle(db2, userId, reservation, neurons) {
  await db2.prepare("UPDATE ai_usage SET neurons = MAX(0, neurons + ?) WHERE day = ? AND user_id IN (?, ?)").bind(neurons - reservation.reserved, reservation.day, userId, GLOBAL).run();
}
async function refund(db2, userId, reservation) {
  await db2.prepare("UPDATE ai_usage SET messages = MAX(0, messages - ?), neurons = MAX(0, neurons - ?) WHERE day = ? AND user_id IN (?, ?)").bind(reservation.count, reservation.reserved, reservation.day, userId, GLOBAL).run();
}
async function readUsage(db2, userId, now = /* @__PURE__ */ new Date(), limits = AI_LIMITS) {
  const used = await db2.prepare("SELECT messages FROM ai_usage WHERE user_id = ? AND day = ?").bind(userId, utcDay(now)).first("messages") ?? 0;
  return { remaining: Math.max(0, limits.studentDailyMessages - used), limit: limits.studentDailyMessages };
}
function estimateNeurons(model, usage) {
  if (typeof usage.neurons === "number") return usage.neurons;
  return (usage.promptTokens * model.neuronsPerMillion.input + usage.completionTokens * model.neuronsPerMillion.output) / 1e6;
}

// src/lib/ai/sse.ts
var number = (value) => typeof value === "number" && Number.isFinite(value) ? value : 0;
async function* readSse(stream2) {
  const reader = stream2.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let usage = null;
  let cut = false;
  const handle = function* (line) {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    let raw;
    try {
      raw = JSON.parse(data);
    } catch {
      return;
    }
    if (typeof raw.response === "string" && raw.response) yield { type: "text", text: raw.response };
    for (const choice of raw.choices ?? []) {
      const content = choice?.delta?.content;
      if (typeof content === "string" && content) yield { type: "text", text: content };
      if (choice?.finish_reason === "length") cut = true;
    }
    if (raw.usage) {
      const next = { promptTokens: number(raw.usage.prompt_tokens), completionTokens: number(raw.usage.completion_tokens) };
      if (typeof raw.usage.neurons === "number") next.neurons = raw.usage.neurons;
      const total = (u) => u.promptTokens + u.completionTokens;
      if (!usage || total(next) >= total(usage)) usage = next;
    }
  };
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = done ? "" : lines.pop();
      for (const line of lines) yield* handle(line.replace(/\r$/, ""));
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
  if (cut) yield { type: "cut" };
  if (usage) yield { type: "usage", usage };
}

// src/lib/ai/workers-ai.ts
function workersAiProvider(ai) {
  return {
    name: "workers-ai",
    async *stream(request) {
      const output = await ai.run(request.model, {
        ...request.options,
        messages: request.messages,
        max_tokens: request.maxTokens,
        temperature: request.temperature ?? 0.3,
        stream: true,
        stream_options: { include_usage: true }
      });
      if (!(output instanceof ReadableStream)) throw new Error("Workers AI no ha devuelto un streaming.");
      yield* readSse(output);
    }
  };
}

// src/lib/ai/api.ts
function chooseProvider(env2) {
  if (env2.AI_PROVIDER === "fake") return fakeProvider({ delayMs: 25 });
  return env2.AI ? workersAiProvider(env2.AI) : null;
}
var MAX_BODY = 3e4;
var TEXT = {
  noProvider: "La IA no est\xE1 disponible ahora mismo. Int\xE9ntalo m\xE1s tarde.",
  noExercise: "No encuentro ese ejercicio.",
  noConversation: "Esa conversaci\xF3n ya no existe.",
  empty: "Escribe tu pregunta.",
  long: `Tu pregunta es demasiado larga (m\xE1ximo ${AI_LIMITS.messageChars} caracteres).`,
  invalid: "Petici\xF3n no v\xE1lida.",
  failed: "La IA no ha podido responder. Int\xE9ntalo otra vez: esta pregunta no cuenta.",
  broken: "La respuesta se ha cortado por un error. Si quieres, p\xEDdeme que siga.",
  tooLong: "La respuesta era larga y se ha cortado. P\xEDdeme que siga.",
  server: "Algo ha fallado. Int\xE9ntalo otra vez en un momento.",
  photoBig: "La foto es demasiado grande.",
  photoInvalid: "No se ha podido leer la foto. Prueba con otra."
};
var reply2 = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
var question = external_exports.string().max(AI_LIMITS.messageChars, TEXT.long);
var turn = external_exports.object({ role: external_exports.enum(["user", "assistant"]), content: external_exports.string().min(1).max(8e3) }).strict();
var bodySchema = external_exports.discriminatedUnion("action", [
  external_exports.object({
    action: external_exports.literal("exercise"),
    subject: external_exports.string().min(1).max(40),
    exerciseId: external_exports.string().min(1).max(200),
    mode: external_exports.enum(["explain", "hint", "ask"]),
    question: question.optional(),
    history: external_exports.array(turn).max(AI_LIMITS.historyMessages).default([])
  }).strict(),
  external_exports.object({
    action: external_exports.literal("chat"),
    conversationId: external_exports.string().uuid().optional(),
    message: question,
    photo: external_exports.string().max(AI_LIMITS.photo.maxChars, TEXT.photoBig).refine(isJpegDataUrl, TEXT.photoInvalid).optional()
  }).strict(),
  external_exports.object({ action: external_exports.literal("delete"), id: external_exports.string().min(1).max(100) }).strict(),
  external_exports.object({ action: external_exports.literal("delete_all") }).strict()
]);
var USER_MESSAGES = new Set(Object.values(TEXT));
async function readBody(req, max) {
  if (Number(req.headers.get("content-length") || 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks = [];
  let size = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {
      });
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
async function handleAi(req, userId, deps) {
  const now = deps.now?.() ?? /* @__PURE__ */ new Date();
  try {
    if (req.method === "GET") {
      const id2 = new URL(req.url).searchParams.get("conversation");
      if (id2) {
        const conversation = await readConversation(deps.db, userId, id2.slice(0, 100));
        return conversation ? reply2({ conversation }) : reply2({ error: TEXT.noConversation }, 404);
      }
      const [conversations, usage] = await Promise.all([listConversations(deps.db, userId), readUsage(deps.db, userId, now)]);
      return reply2({ conversations, ...usage });
    }
    if (req.method !== "POST") return new Response(null, { status: 405 });
    if (req.headers.get("origin") !== new URL(req.url).origin) return reply2({ error: "Origen no autorizado" }, 403);
    const tooBig = () => reply2({ error: "Solicitud demasiado grande" }, 413);
    const raw = await readBody(req, MAX_BODY + AI_LIMITS.photo.maxChars + 1e3);
    if (raw === null) return tooBig();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return reply2({ error: TEXT.invalid }, 400);
    }
    const photo = data?.photo;
    if (raw.length - (typeof photo === "string" ? photo.length : 0) > MAX_BODY) return tooBig();
    let body;
    try {
      body = bodySchema.parse(data);
    } catch (error) {
      const message = error instanceof external_exports.ZodError ? error.issues[0]?.message : void 0;
      return reply2({ error: message && USER_MESSAGES.has(message) ? message : TEXT.invalid }, 400);
    }
    if (body.action === "delete") {
      await deleteConversation(deps.db, userId, body.id);
      return reply2({ deleted: true });
    }
    if (body.action === "delete_all") {
      await deleteAllConversations(deps.db, userId);
      return reply2({ deleted: true });
    }
    if (!deps.provider) return reply2({ error: TEXT.noProvider }, 503);
    if (body.action === "exercise") return await exercise(body, userId, deps, deps.provider, now);
    return await chat(body, userId, deps, deps.provider, now);
  } catch (error) {
    if (error instanceof ChatError) return reply2({ error: error.message }, 400);
    console.error("Error en /api/ai", error);
    return reply2({ error: TEXT.server }, 500);
  }
}
async function exercise(body, userId, deps, provider, now) {
  if (body.mode === "ask" && !body.question?.trim()) return reply2({ error: TEXT.empty }, 400);
  const context = await loadExerciseContext(deps.assets, body.subject, body.exerciseId);
  if (!context) return reply2({ error: TEXT.noExercise }, 404);
  const reservation = await reserve(deps.db, userId, now);
  if (!reservation.ok) return reply2({ error: LIMIT_MESSAGES[reservation.reason], limit: true }, 429);
  const model = AI_MODELS.vision;
  const request = {
    model: model.id,
    options: model.options,
    messages: exerciseMessages(context, body.history, body.mode, body.question),
    maxTokens: AI_LIMITS.maxOutputTokens[body.mode]
  };
  return stream(deps, provider, model, request, { type: "start", remaining: reservation.remaining }, {
    done: async () => {
    },
    failed: () => refund(deps.db, userId, reservation),
    spent: (neurons) => settle(deps.db, userId, reservation, neurons)
  });
}
async function profileOf(db2, userId) {
  const rows = await db2.prepare("SELECT key, value FROM settings WHERE user_id = ? AND key IN ('bach_track', 'selected_subjects')").bind(userId).all();
  const settings2 = Object.fromEntries(rows.results.map((row) => [row.key, row.value]));
  const track = settings2.bach_track ?? "";
  const label = bachTrackLabels[track];
  const ids = label || settings2.selected_subjects ? selectedSubjects(track, settings2.selected_subjects) : [];
  return { track: label, subjects: ids.map((id2) => subjects[id2]).filter(Boolean) };
}
async function describePhoto(provider, photo) {
  const model = AI_MODELS.vision;
  const request = { model: model.id, options: model.options, messages: describeMessages(photo), maxTokens: AI_LIMITS.photo.describeTokens, temperature: 0.2 };
  let text3 = "";
  let usage = null;
  try {
    for await (const event of provider.stream(request)) {
      if (event.type === "text") text3 += event.text;
      else if (event.type === "usage") usage = event.usage;
    }
  } catch (error) {
    console.error("No se pudo describir la foto", error);
  }
  usage ??= { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(text3.length / 4) };
  return { text: cleanDescription(text3), neurons: estimateNeurons(model, usage) };
}
async function chat(body, userId, deps, provider, now) {
  const message = body.message.trim();
  const photo = body.photo;
  if (!message && !photo) return reply2({ error: TEXT.empty }, 400);
  const reservation = await reserve(deps.db, userId, now, AI_LIMITS, photo ? AI_LIMITS.photo.cost : 1);
  if (!reservation.ok) return reply2({ error: LIMIT_MESSAGES[reservation.reason], limit: reservation.reason !== "photo" }, 429);
  let turn2;
  let profile;
  try {
    [turn2, profile] = await Promise.all([
      photo ? startTurn(deps.db, userId, body.conversationId, withPhoto(message, null), now, AI_LIMITS, message ? titleOf(message) : "Foto") : startTurn(deps.db, userId, body.conversationId, message, now),
      profileOf(deps.db, userId)
    ]);
  } catch (error) {
    await refund(deps.db, userId, reservation);
    throw error;
  }
  const described = photo ? describePhoto(provider, photo) : Promise.resolve({ text: null, neurons: 0 });
  const model = photo ? AI_MODELS.vision : AI_MODELS.text;
  const request = {
    model: model.id,
    options: model.options,
    messages: chatMessages(profile, turn2.history, message, photo),
    maxTokens: AI_LIMITS.maxOutputTokens.chat
  };
  const start = { type: "start", remaining: reservation.remaining, conversationId: turn2.conversationId, title: turn2.title };
  return stream(deps, provider, model, request, start, {
    done: async (answer) => {
      await saveAnswer(deps.db, userId, turn2.conversationId, answer, deps.now?.() ?? /* @__PURE__ */ new Date());
      if (!photo) return;
      const description = await described;
      const title = turn2.created && !message && description.text ? titleOf("Foto: " + description.text) : void 0;
      await updateQuestion(deps.db, userId, turn2, withPhoto(message, description.text), title);
      return title;
    },
    failed: async () => {
      await refund(deps.db, userId, reservation);
      await undoTurn(deps.db, userId, turn2);
      const { neurons } = await described;
      if (neurons) await settle(deps.db, userId, { day: reservation.day, reserved: 0 }, neurons);
    },
    spent: async (neurons) => settle(deps.db, userId, reservation, neurons + (await described).neurons)
  });
}
function promptTokens(messages2) {
  let tokens = 0;
  for (const message of messages2) {
    for (const part of typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content) {
      tokens += part.type === "text" ? Math.ceil(part.text.length / 4) : 300;
    }
  }
  return tokens;
}
function stream(deps, provider, model, request, start, hooks) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  let open = true;
  const send = (event) => {
    if (!open) return;
    writer.write(encoder.encode(JSON.stringify(event) + "\n")).catch(() => {
      open = false;
    });
  };
  const work = (async () => {
    send(start);
    let answer = "";
    let cut = false;
    let broken = false;
    let usage = null;
    try {
      for await (const event of provider.stream(request)) {
        if (event.type === "text") {
          answer += event.text;
          send(event);
        } else if (event.type === "cut") cut = true;
        else usage = event.usage;
      }
    } catch (error) {
      console.error("La IA ha fallado", error);
      broken = true;
    }
    try {
      if (!answer.trim()) {
        await hooks.failed();
        send({ type: "error", message: TEXT.failed });
      } else {
        if (broken || cut) {
          const note = `

_${broken ? TEXT.broken : TEXT.tooLong}_`;
          answer += note;
          send({ type: "text", text: note });
        }
        usage ??= { promptTokens: promptTokens(request.messages), completionTokens: Math.ceil(answer.length / 4) };
        const [title] = await Promise.all([hooks.done(answer), hooks.spent(estimateNeurons(model, usage))]);
        send({ type: "done", cut: broken || cut, ...title ? { title } : {} });
      }
    } catch (error) {
      console.error("No se pudo guardar la respuesta de la IA", error);
      send({ type: "error", message: TEXT.server });
    }
    await writer.close().catch(() => {
    });
  })();
  deps.waitUntil(work);
  return new Response(readable, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
  });
}

// src/cloud-worker.ts
var token = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, "0")).join("");
async function hash(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))), (x) => x.toString(16).padStart(2, "0")).join("");
}
function cookie(req, key) {
  return (req.headers.get("Cookie") || "").split(";").map((x) => x.trim()).find((x) => x.startsWith(key + "="))?.slice(key.length + 1) || "";
}
function redirect(url, cookies = []) {
  const h = new Headers({ "Location": url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers: h });
}
var settings = "; Secure; HttpOnly; SameSite=Lax; Path=/";
var login = "__Host-norte-login";
var session = "__Host-norte-session";
var cloud_worker_default = { async fetch(req, env2, ctx) {
  const url = new URL(req.url), path = url.pathname, callback = url.origin + "/auth/callback";
  if (path === "/auth/start") {
    if (!env2.GOOGLE_CLIENT_ID || !env2.GOOGLE_CLIENT_SECRET) return new Response("Norte Student est\xE1 instalado. Falta configurar el acceso con Google.", { status: 503 });
    const state = token(), u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    u.search = new URLSearchParams({ client_id: env2.GOOGLE_CLIENT_ID, redirect_uri: callback, response_type: "code", scope: "openid email", state }).toString();
    return redirect(u.href, [login + "=" + state + settings + "; Max-Age=600"]);
  }
  try {
    await ensureSchema(env2.DB, schema_default);
  } catch (e) {
    console.error("No se pudo aplicar el esquema", e);
    const text3 = "No se pudo conectar con la base de datos. Int\xE9ntalo en un momento.";
    return path.startsWith("/api/") ? Response.json({ error: text3 }, { status: 503, headers: { "Cache-Control": "no-store" } }) : new Response(text3, { status: 503 });
  }
  if (path === "/auth/callback") {
    const state = cookie(req, login);
    if (!state || url.searchParams.get("state") !== state || !url.searchParams.get("code")) return new Response("Acceso cancelado. Vuelve al inicio.", { status: 403 });
    const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: env2.GOOGLE_CLIENT_ID, client_secret: env2.GOOGLE_CLIENT_SECRET, code: url.searchParams.get("code"), grant_type: "authorization_code", redirect_uri: callback }) });
    if (!response.ok) return new Response("Google no ha confirmado el acceso.", { status: 403 });
    const grant = await response.json();
    const identity = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + grant.access_token } });
    if (!identity.ok) return new Response("No se pudo confirmar la cuenta.", { status: 403 });
    const user = await identity.json();
    if (typeof user.sub !== "string" || !user.sub || user.email_verified !== true) return new Response("Cuenta sin verificar.", { status: 403 });
    const key = token(), now = Date.now();
    await env2.DB.batch([env2.DB.prepare("DELETE FROM sessions WHERE expires<=?").bind(now), env2.DB.prepare("INSERT INTO sessions VALUES (?,?,?)").bind(await hash(key), user.sub, now + 6048e5)]);
    return redirect("/", [session + "=" + key + settings + "; Max-Age=604800", login + "=" + settings + "; Max-Age=0"]);
  }
  const raw = cookie(req, session);
  if (path === "/oauth2/sign_out") {
    if (raw) await env2.DB.prepare("DELETE FROM sessions WHERE digest=?").bind(await hash(raw)).run();
    return redirect("/", [session + "=" + settings + "; Max-Age=0"]);
  }
  const account = raw && await env2.DB.prepare("SELECT account FROM sessions WHERE digest=? AND expires>?").bind(await hash(raw), Date.now()).first("account");
  if (path === "/api/workspace") {
    if (!account) return Response.json({ error: "Inicia sesi\xF3n." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    if (req.method === "GET") return GET(account);
    if (req.method === "POST") return POST(req, account);
    return new Response(null, { status: 405 });
  }
  if (path === "/api/ai") {
    if (!account) return Response.json({ error: "Inicia sesi\xF3n." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    return handleAi(req, account, { db: env2.DB, provider: chooseProvider(env2), assets: (file) => env2.ASSETS.fetch(new Request(new URL(file, url.origin))), waitUntil: (task) => ctx.waitUntil(task) });
  }
  if ((path === "/" || path === "/index.html") && !account) return redirect("/auth/start");
  return env2.ASSETS.fetch(req);
} };
export {
  cloud_worker_default as default
};
