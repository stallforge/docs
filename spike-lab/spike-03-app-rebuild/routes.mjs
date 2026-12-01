// UNTESTED DRAFT
function makeSchema(tag) {
  return {
    type: 'object',
    additionalProperties: false,
    required: [`name_${tag}`],
    properties: {
      [`name_${tag}`]: { type: 'string', minLength: 1, maxLength: 64 },
      [`count_${tag}`]: { type: 'integer', minimum: 0, maximum: 1000 },
      [`mode_${tag}`]: { enum: [`a_${tag}`, `b_${tag}`, `c_${tag}`] },
      [`nested_${tag}`]: {
        type: 'object',
        additionalProperties: false,
        properties: { [`inner_${tag}`]: { type: 'string' } }
      },
      [`tags_${tag}`]: { type: 'array', items: { type: 'string' }, maxItems: 8 },
      [`flag_${tag}`]: { type: 'boolean' }
    }
  };
}

// n route definitions: even positions are GET /<tag>/items/:id, odd positions are POST /<tag>/items.
// Every schema contains the tag in its property names and enum values, so every schema hash differs.
// The same prefix always gives the same schemas.
export function makeRouteSet(n, { prefix = 'p' } = {}) {
  const routes = [];
  for (let k = 0; k < n; k += 1) {
    const tag = `${prefix}${k}`;
    const isGet = k % 2 === 0;
    routes.push({
      id: tag,
      method: isGet ? 'GET' : 'POST',
      path: isGet ? `/${tag}/items/:id` : `/${tag}/items`,
      schema: makeSchema(tag)
    });
  }
  return routes;
}