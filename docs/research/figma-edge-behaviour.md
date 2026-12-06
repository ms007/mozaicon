# Figma behaviour at the edges of select, resize and draw

Research for issue #287, feeding the rewrite of the Canvas Input Dispatcher spec (#274). Researched 2026-12-06.

## Summary

Figma's primary sources do not document any of the four edge cases directly. The help center covers locked layers and clearing a selection in general terms. Nothing official covers drag thresholds or Escape during a pointer gesture. Each section below separates what a source says from what is inferred. The inferences are not verified against a running Figma. A five-minute manual check in Figma would settle all four questions.

## Sources

- [Select layers and objects](https://help.figma.com/hc/en-us/articles/360040449873), Figma help center
- [Lock and unlock layers](https://help.figma.com/hc/en-us/articles/360041596573), Figma help center
- [In UI3 dragging inside sections moves the section instead of selecting](https://forum.figma.com/suggest-a-feature-11/in-ui3-dragging-inside-sections-moves-the-section-instead-of-selecting-21259), Figma forum, answer by Community Support relaying the Figma team (2024-10-18)
- [Improvement suggestion: cancel drag operation with ESC](https://forum.figma.com/suggest-a-feature-11/improvement-suggestion-cancel-drag-operation-with-esc-56701), Figma forum, user feature request with no staff reply (2026-08-04)
- [Design tool canvas handles](https://bjango.com/articles/designtoolcanvashandles/), Bjango, third-party analysis (low trust, used only as a hint)

## 1. Locked layers: marquee and click (O5)

What the sources say:

- "If you lock an object or layer, you can't select it via the normal left-click selection process. However, you can select it via the Select layer menu." ([Select layers and objects](https://help.figma.com/hc/en-us/articles/360040449873))
- "When you lock a layer, you can't interact with or move it around in the canvas." ([Lock and unlock layers](https://help.figma.com/hc/en-us/articles/360041596573))
- A marquee starts with "Click and hold on an empty part of the canvas." To clear a selection, "Click anywhere on the canvas" or press Esc. ([Select layers and objects](https://help.figma.com/hc/en-us/articles/360040449873))
- For sections, the Figma team says a drag inside an unselected section starts a marquee, while a drag on a selected section moves it ([forum, staff answer](https://forum.figma.com/suggest-a-feature-11/in-ui3-dragging-inside-sections-moves-the-section-instead-of-selecting-21259)). This is about sections, not locked layers.

No primary source says whether a press-drag on a locked layer starts a marquee, or whether a click on a locked layer clears the selection.

Inference (unverified): the help center treats a locked layer as something the pointer cannot interact with, so a press on it probably behaves like a press on empty canvas. That would mean a drag starts a marquee and a click clears the selection. The help center wording "click anywhere on the canvas" fits this reading but does not prove it.

## 2. Resize drag threshold (O6)

No primary source found. Figma documents no drag threshold for selection handles and no setting for one.

The only related note is third party. Bjango reports that Figma does not compensate for the offset between the pointer and the handle centre, so the first frame of a resize can jump ([Design tool canvas handles](https://bjango.com/articles/designtoolcanvashandles/)). That implies the geometry follows the pointer from the first move event, which points towards no threshold. Treat this as a hint only.

## 3. Escape during a resize

No primary source found, neither for before the first movement nor after it.

Indirect evidence: a user feature request from August 2026 asks for Esc to cancel an ongoing drag and restore the original position, and says "Currently, the only way to undo this action is to use Ctrl+Z" ([forum request](https://forum.figma.com/suggest-a-feature-11/improvement-suggestion-cancel-drag-operation-with-esc-56701)). It has no staff reply and talks about moving, not resizing. If it is accurate, Escape does not cancel a pointer gesture in Figma, and the change is kept on release.

The help center lists Esc as a way to clear the selection ([Select layers and objects](https://help.figma.com/hc/en-us/articles/360040449873)), but says nothing about Esc while the pointer is held.

Inference (unverified): before the first movement there is nothing to commit, so release commits nothing either way. After movement, the user report suggests release keeps the resized geometry. Whether Escape mid-gesture clears the selection is unknown.

## 4. Escape during drag-to-move of an unselected layer

No primary source found.

The same user request ([forum request](https://forum.figma.com/suggest-a-feature-11/improvement-suggestion-cancel-drag-operation-with-esc-56701)) suggests Escape does not cancel a move in Figma. If so, there is no cancel state to describe. The layer is selected on press, the move commits on release, and the open question becomes whether a stray Escape during the drag clears the selection, which no source answers.

Inference (unverified): Figma selects an unselected layer on pointer down, before the move starts. If an editor adds an Escape cancel that Figma lacks, keeping that press-time selection after the cancel is the closest match to Figma's model, because the selection change happened before the gesture that was cancelled.

## Confidence

| Question                                                    | Answer                                                                    | Confidence |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- | ---------- |
| 1. Locked layer drag starts marquee, click clears selection | Not documented; likely yes, by the "cannot interact" wording              | Low        |
| 2. Resize drag threshold                                    | Not documented; likely none                                               | Low        |
| 3. Escape during resize                                     | Not documented; Esc probably does not cancel, release commits             | Low        |
| 4. Escape during move of unselected layer                   | Not documented; Esc probably does not cancel, so the layer stays selected | Low        |
