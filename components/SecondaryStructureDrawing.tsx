import { useId } from 'react';
import styles from '../styles/ProteinStructureHierarchy.module.css';

export default function SecondaryStructureDrawing() {
  const id = useId();
  return (
    <figure className={styles.secondaryDrawing}>
      <svg
        viewBox="0 0 760 520"
        role="img"
        aria-labelledby={`${id}-title ${id}-description`}
      >
        <title id={`${id}-title`}>Two common secondary protein shapes</title>
        <desc id={`${id}-description`}>
          A teal alpha helix and a gold beta sheet made from three folded
          arrow-shaped strands. Dotted blue lines between the strands show
          hydrogen bonds. A curved blue line shows a connecting loop in the
          protein chain.
        </desc>
        <text className={styles.diagramLabel} x="75" y="48">
          ALPHA HELIX
        </text>
        <text className={styles.diagramSmall} x="75" y="72">
          one chain coils into a spiral
        </text>
        <path
          className={styles.helixOutline}
          d="M94 132 C94 88 154 88 154 132 S214 176 214 132 S274 88 274 132 S334 176 334 132 S394 88 394 132 S454 176 454 132 S514 88 514 132 S574 176 574 132 S634 88 634 132"
        />
        <path
          className={styles.helixRibbon}
          d="M94 132 C94 88 154 88 154 132 S214 176 214 132 S274 88 274 132 S334 176 334 132 S394 88 394 132 S454 176 454 132 S514 88 514 132 S574 176 574 132 S634 88 634 132"
        />
        <path
          className={styles.loop}
          d="M634 132 C692 170 693 236 638 262 C598 282 565 254 530 263"
        />
        <text className={styles.diagramSmall} x="76" y="274">
          loop / coil
        </text>

        <text className={styles.diagramLabel} x="75" y="320">
          BETA SHEET
        </text>
        <text className={styles.diagramSmall} x="75" y="344">
          several strands line up side by side
        </text>
        <path
          className={styles.sheetRibbon}
          d="M120 360 H565 L610 378 L565 396 H120 Z"
        />
        <path
          className={styles.sheetRibbonAlt}
          d="M610 404 H165 L120 422 L165 440 H610 Z"
        />
        <path
          className={styles.sheetRibbon}
          d="M120 448 H565 L610 466 L565 484 H120 Z"
        />
        <path
          className={styles.bondLine}
          d="M210 397 V403 M286 397 V403 M362 397 V403 M438 397 V403 M514 397 V403 M210 441 V447 M286 441 V447 M362 441 V447 M438 441 V447 M514 441 V447"
        />
        <text className={styles.diagramSmall} x="634" y="410">
          hydrogen
        </text>
        <text className={styles.diagramSmall} x="634" y="431">
          bonds
        </text>
        <path className={styles.callout} d="M616 416 H630" />
      </svg>
    </figure>
  );
}
