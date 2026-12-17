// @ts-check
/* assign-drag-events.js — Assignments: drag and hover handlers. Moved from teacher/page-assignments.js
   on 2026-11-26 with scripts/split/cut.mjs, as text, unchanged. PageAssignments hands
   over what this file uses through configure(). It loads before page-assignments.js. */
export const AssignDragEvents = (function () {
  'use strict';

  /* Handed over by PageAssignments (configure). */
  var /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['AC']} */ AC,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_canStack']} */ _canStack,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_clearDropMarker']} */ _clearDropMarker,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_clearMergeState']} */ _clearMergeState,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_hasNameTip']} */ _hasNameTip,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_hideChipTip']} */ _hideChipTip,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_queueNameTip']} */ _queueNameTip,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_setDropMarker']} */ _setDropMarker,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_showChipTip']} */ _showChipTip,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['mergeToNewModule']} */ mergeToNewModule,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onAssessDragEnd']} */ onAssessDragEnd,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onAssessDragStart']} */ onAssessDragStart,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onFolderDrop']} */ onFolderDrop,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onModuleDragEnd']} */ onModuleDragEnd,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onModuleDragStart']} */ onModuleDragStart,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onModuleDropZoneDrop']} */ onModuleDropZoneDrop,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['pageState']} */ pageState,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['reorderAssessment']} */ reorderAssessment,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['collabDragStart']} */ collabDragStart,
    /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['collabDrop']} */ collabDrop;
  /** @param {Partial<import('../types/strict/L0-06').AssignDragEventsHandover>} h */
  function configure(h) {
    if ('AC' in h) AC = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['AC']} */ (h.AC);
    if ('_canStack' in h)
      _canStack = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_canStack']} */ (h._canStack);
    if ('_clearDropMarker' in h)
      _clearDropMarker = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_clearDropMarker']} */ (
        h._clearDropMarker
      );
    if ('_clearMergeState' in h)
      _clearMergeState = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_clearMergeState']} */ (
        h._clearMergeState
      );
    if ('_hasNameTip' in h)
      _hasNameTip = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_hasNameTip']} */ (
        h._hasNameTip
      );
    if ('_hideChipTip' in h)
      _hideChipTip = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_hideChipTip']} */ (
        h._hideChipTip
      );
    if ('_queueNameTip' in h)
      _queueNameTip = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_queueNameTip']} */ (
        h._queueNameTip
      );
    if ('_setDropMarker' in h)
      _setDropMarker = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_setDropMarker']} */ (
        h._setDropMarker
      );
    if ('_showChipTip' in h)
      _showChipTip = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['_showChipTip']} */ (
        h._showChipTip
      );
    if ('mergeToNewModule' in h)
      mergeToNewModule = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['mergeToNewModule']} */ (
        h.mergeToNewModule
      );
    if ('onAssessDragEnd' in h)
      onAssessDragEnd = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onAssessDragEnd']} */ (
        h.onAssessDragEnd
      );
    if ('onAssessDragStart' in h)
      onAssessDragStart = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onAssessDragStart']} */ (
        h.onAssessDragStart
      );
    if ('onFolderDrop' in h)
      onFolderDrop = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onFolderDrop']} */ (
        h.onFolderDrop
      );
    if ('onModuleDragEnd' in h)
      onModuleDragEnd = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onModuleDragEnd']} */ (
        h.onModuleDragEnd
      );
    if ('onModuleDragStart' in h)
      onModuleDragStart = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onModuleDragStart']} */ (
        h.onModuleDragStart
      );
    if ('onModuleDropZoneDrop' in h)
      onModuleDropZoneDrop =
        /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['onModuleDropZoneDrop']} */ (
          h.onModuleDropZoneDrop
        );
    if ('pageState' in h)
      pageState = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['pageState']} */ (h.pageState);
    if ('reorderAssessment' in h)
      reorderAssessment = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['reorderAssessment']} */ (
        h.reorderAssessment
      );
    if ('collabDragStart' in h)
      collabDragStart = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['collabDragStart']} */ (
        h.collabDragStart
      );
    if ('collabDrop' in h)
      collabDrop = /** @type {import('../types/strict/L0-06').AssignDragEventsHandover['collabDrop']} */ (h.collabDrop);
  }

  /* ── Drag event handlers (delegated) ────────────────────── */
  /* A card or a folder moves only from its grip (⠿). The whole card and folder were draggable, so a drag that
     began in a score box, a comment or between rows picked the card up mid-typing (Colin and a teacher,
     Nov 26, 2026). Pressing a grip makes its card or folder draggable until the pointer goes down anywhere
     else or the drag ends; nothing else on them is. */
  /** @type {HTMLElement | null} */
  var _gripped = null;
  /* What an event's target sits inside: its closest match for a selector. A drag of selected text has a
     Text node for a target, which has no closest(), so the parent element stands in (null when none). */
  /** @param {{ target: HTMLElement | null }} e @param {string} sel @returns {AssignDataEl | null} */
  function _adeClosest(e, sel) {
    var t = e.target;
    if (t && t.nodeType === 3) t = t.parentElement;
    return /** @type {AssignDataEl | null} */ (t && t.closest ? t.closest(sel) : null);
  }
  function _letGo() {
    if (_gripped) _gripped.draggable = false;
    _gripped = null;
  }
  function _grip(/** @type {import('../types/strict/L0-06').PointerEv} */ e) {
    _letGo();
    var grip = _adeClosest(e, '.assess-grip, .mod-folder-grip');
    var item = /** @type {HTMLElement | null} */ (grip && grip.closest('[data-assess-drag], [data-module-drag]'));
    if (!item) return;
    item.draggable = true;
    _gripped = item;
  }
  function _handleDragStart(/** @type {import('../types/strict/L0-06').DragEv} */ e) {
    // Dragging selected text is the browser's own drag: nothing here touches it.
    if (!e.target || e.target.nodeType !== 1) return;
    // Collab drag must be checked FIRST — members are nested inside assess cards
    var collabDrag = _adeClosest(e, '[data-collab-drag-sid]');
    if (collabDrag) {
      collabDragStart(e, collabDrag.dataset.collabDragSid, parseInt(collabDrag.dataset.collabDragGroup, 10));
      return;
    }
    var moved = _adeClosest(e, '[data-assess-drag], [data-module-drag]');
    if (moved && moved !== _gripped) {
      e.preventDefault(); // not from its grip
      return;
    }
    var assessDrag = _adeClosest(e, '[data-assess-drag]');
    if (assessDrag) {
      onAssessDragStart(e, assessDrag.dataset.assessDrag);
      return;
    }
    var moduleDrag = _adeClosest(e, '[data-module-drag]');
    if (moduleDrag) {
      onModuleDragStart(e, moduleDrag.dataset.moduleDrag);
      return;
    }
  }
  function _handleDragEnd(/** @type {import('../types/strict/L0-06').DragEv} */ e) {
    _letGo();
    // A student dropped nowhere, or back where they were, comes back into view.
    AC.collabDragEnd();
    if (pageState._dragAssessId) {
      onAssessDragEnd();
      return;
    }
    if (pageState._dragModuleId) {
      onModuleDragEnd();
      return;
    }
    pageState._dragSid = null;
    pageState._dragFromGroup = null;
  }
  function _handleDragOver(/** @type {import('../types/strict/L0-06').DragEv} */ e) {
    // Module drop zone
    var dropZone = _adeClosest(e, '[data-mod-drop-zone]');
    if (dropZone && pageState._dragModuleId) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      dropZone.classList.add('drag-over');
      return;
    }
    // Over a card: reorder (check BEFORE folder drop — cards are inside folders)
    var cardDrop = _adeClosest(e, '[data-assess-card-drop]');
    if (cardDrop && pageState._dragAssessId && !pageState._dragModuleId) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      document.querySelectorAll('.mod-folder.drag-over').forEach(function (el) {
        el.classList.remove('drag-over');
      });
      var targetId = cardDrop.dataset.assessCardDrop;
      if (targetId === pageState._dragAssessId) {
        _clearDropMarker();
        _clearMergeState();
        return;
      }
      var rect = cardDrop.getBoundingClientRect();
      var y = e.clientY - rect.top;
      if (y > rect.height / 3 && y < (rect.height * 2) / 3 && _canStack(pageState._dragAssessId, targetId)) {
        // Middle third: hold to stack the two into a new module.
        _clearDropMarker();
        if (pageState._mergeTargetId === targetId) return;
        _clearMergeState();
        pageState._mergeTargetId = targetId;
        pageState._mergeHoverTimer = setTimeout(function () {
          pageState._mergeAnimating = true;
          var el = document.getElementById('ac-' + targetId);
          if (el) el.classList.add('merge-target');
        }, 300);
        return;
      }
      // Top or bottom: reorder.
      if (pageState._mergeTargetId) _clearMergeState();
      _setDropMarker(cardDrop, y > rect.height / 2);
      return;
    }
    // Folder drop
    var folderDrop = _adeClosest(e, '[data-folder-drop]');
    if (folderDrop && !pageState._dragModuleId && pageState._dragAssessId) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (!folderDrop.classList.contains('drag-over')) folderDrop.classList.add('drag-over');
      return;
    }
    // Collab group drop
    var collabDrop = _adeClosest(e, '[data-collab-drop]');
    if (collabDrop) {
      e.preventDefault();
      collabDrop.classList.add('drag-over');
      return;
    }
  }
  function _handleDragLeave(/** @type {import('../types/strict/L0-06').DragLeaveEv} */ e) {
    var dropZone = _adeClosest(e, '[data-mod-drop-zone]');
    if (dropZone) {
      dropZone.classList.remove('drag-over');
      return;
    }
    // Card leave (check before folder — cards are inside folders)
    var cardDrop = _adeClosest(e, '[data-assess-card-drop]');
    if (cardDrop) {
      if (cardDrop.contains(e.relatedTarget)) return;
      cardDrop.classList.remove('drop-before', 'drop-after');
      if (pageState._mergeTargetId === cardDrop.dataset.assessCardDrop) _clearMergeState();
      return;
    }
    var folderDrop = _adeClosest(e, '[data-folder-drop]');
    if (folderDrop && !folderDrop.contains(e.relatedTarget)) {
      folderDrop.classList.remove('drag-over');
      return;
    }
    var collabDrop = _adeClosest(e, '[data-collab-drop]');
    if (collabDrop) {
      collabDrop.classList.remove('drag-over');
      return;
    }
  }
  function _handleDrop(/** @type {import('../types/strict/L0-06').DragEv} */ e) {
    // Module drop zone
    var dropZone = _adeClosest(e, '[data-mod-drop-zone]');
    if (dropZone && pageState._dragModuleId) {
      onModuleDropZoneDrop(e, parseInt(dropZone.dataset.dropIndex, 10));
      return;
    }
    // Card drop: reorder (check before folder — cards are inside folders)
    var cardDrop = _adeClosest(e, '[data-assess-card-drop]');
    if (cardDrop && pageState._dragAssessId && !pageState._dragModuleId) {
      e.preventDefault();
      e.stopPropagation();
      var dragId = pageState._dragAssessId;
      var stackOn = pageState._mergeAnimating && pageState._mergeTargetId === cardDrop.dataset.assessCardDrop;
      var after = cardDrop.classList.contains('drop-after');
      var placed = after || cardDrop.classList.contains('drop-before');
      _clearDropMarker();
      _clearMergeState();
      pageState._dragAssessId = null;
      if (stackOn && dragId !== cardDrop.dataset.assessCardDrop) {
        mergeToNewModule(dragId, cardDrop.dataset.assessCardDrop);
        return;
      }
      if (placed && dragId !== cardDrop.dataset.assessCardDrop)
        reorderAssessment(dragId, cardDrop.dataset.assessCardDrop, after);
      return;
    }
    // Folder drop
    var folderDrop = _adeClosest(e, '[data-folder-drop]');
    if (folderDrop && pageState._dragAssessId) {
      folderDrop.classList.remove('drag-over');
      onFolderDrop(e, folderDrop.dataset.folderDrop);
      return;
    }
    // Collab drop
    var collabDropEl = _adeClosest(e, '[data-collab-drop]');
    if (collabDropEl) {
      collabDrop(e, parseInt(collabDropEl.dataset.collabDrop, 10));
      return;
    }
  }

  /* ── Mouseenter/mouseleave for rubric tooltips ──────────── */
  function _handleMouseOver(/** @type {import('../types/strict/L0-06').MouseEv} */ e) {
    var chip = _adeClosest(e, '[data-chip-tip]');
    if (chip && chip !== pageState._chipTipSource) _showChipTip(chip);
    var nameLabel = _adeClosest(e, '.rsg-criterion-label');
    if (nameLabel && nameLabel !== pageState._chipTipSource && Date.now() - pageState._lastTouch > 800)
      _queueNameTip(nameLabel);
  }
  function _handleMouseOut(/** @type {import('../types/strict/L0-06').MouseEv} */ e) {
    var chip = _adeClosest(e, '[data-chip-tip]');
    if (chip && chip === pageState._chipTipSource && !(e.relatedTarget && chip.contains(e.relatedTarget)))
      _hideChipTip();
    var nameLabel = _adeClosest(e, '.rsg-criterion-label');
    if (nameLabel && !(e.relatedTarget && nameLabel.contains(e.relatedTarget))) {
      clearTimeout(pageState._nameTipTimer ?? undefined);
      // A tap's emulated mouseout (a mouse pointer left elsewhere) is not
      // the finger leaving: the tip a tap showed stays until the next tap.
      if (nameLabel === pageState._chipTipSource && Date.now() - pageState._lastTouch > 800) _hideChipTip();
    }
  }

  /* "New Rubric" and "Criterion 2" are real names, so a rubric or criterion
     saved untouched still has one. Typing used to go in front of them ("Lab
     Report RubricNew Rubric"); the default name is now selected when its box
     gets the focus, so typing replaces it (Nov 3 sweep). */
  var DEFAULT_NAME_RE = /^(New Rubric|Criterion \d+)$/;
  function _selectDefaultName(/** @type {import('../types/strict/L0-06').BoxFocusEv} */ e) {
    var t = e.target;
    if (!t || (t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA') || !DEFAULT_NAME_RE.test(t.value)) return;
    if (!t.closest('#rubric-modal, #new-assess-form')) return;
    t.select();
    // A click that gave the focus would put the caret back on mouseup.
    var keep = function (/** @type {Event} */ ev) {
      if (ev.target === t) ev.preventDefault();
    };
    t.addEventListener('mouseup', keep, { once: true });
    setTimeout(function () {
      t.removeEventListener('mouseup', keep);
    }, 500);
  }

  function _handlePointerDown(/** @type {import('../types/strict/L0-06').PointerEv} */ e) {
    _grip(e);
    var nameLabel = _adeClosest(e, '.rsg-criterion-label');
    if (pageState._chipTipSource && pageState._chipTipSource.classList.contains('rsg-criterion-label')) _hideChipTip();
    else if (nameLabel && e.pointerType === 'touch' && _hasNameTip(nameLabel)) _showChipTip(nameLabel);
    if (e.pointerType === 'touch') pageState._lastTouch = Date.now();
  }

  return {
    configure: configure,
    _handleDragEnd: _handleDragEnd,
    _handleDragLeave: _handleDragLeave,
    _handleDragOver: _handleDragOver,
    _handleDragStart: _handleDragStart,
    _handleDrop: _handleDrop,
    _handleMouseOut: _handleMouseOut,
    _handleMouseOver: _handleMouseOver,
    _handlePointerDown: _handlePointerDown,
    _selectDefaultName: _selectDefaultName,
  };
})();

window.AssignDragEvents = AssignDragEvents; // bridge until the classic files that read it import it
