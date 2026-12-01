// UNTESTED DRAFT
// A catalog-like plugin. It never passes a tenant or scope value to the SDK.
export default {
  async register(sdk) {
    await sdk.events.on('note.created', 'onNoteCreated');
    await sdk.jobs.register('cleanup', '0 3 * * *', 'nightlyCleanup');
    await sdk.logger.info('notes ready');
  }
};

// Handlers are called by name by the host. This replaces any callback-style registration.
export const handlers = {
  async onNoteCreated(payload, sdk) {
    await sdk.data.insert('note_events', { id: `ev-${payload.id}`, note_id: payload.id });
  },
  async nightlyCleanup(_input, sdk) {
    const archived = await sdk.data.list('notes', { where: { archived: true }, limit: 500 });
    for (const note of archived.items) {
      await sdk.data.delete('notes', note.id);
    }
    return { removed: archived.items.length };
  }
};

// Plugin-side functions that the contract suite calls with an sdk object.
export const api = {
  createNote(sdk, input) {
    return sdk.data.insert('notes', {
      ...(input.id ? { id: input.id } : {}),
      title: input.title,
      body: input.body ?? '',
      price: input.price ?? '0.00',
      archived: input.archived ?? false
    });
  },
  getNote(sdk, id) {
    return sdk.data.get('notes', id);
  },
  listNotes(sdk, options) {
    return sdk.data.list('notes', options);
  },
  updateNote(sdk, id, patch) {
    return sdk.data.update('notes', id, patch);
  },
  deleteNote(sdk, id) {
    return sdk.data.delete('notes', id);
  },
  announce(sdk, note) {
    return sdk.events.emit('note.created', { id: note.id });
  }
};