import { skillsOf } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import { skillsPanel } from '../model/panels.ts';
import { Panel } from './Panel.tsx';
import css from './SkillsPanel.module.css';
import { useWriting } from './writing.ts';

/** Every skill with a mark, by its folder. */
export function SkillsPanel({ onClose }: { readonly onClose: () => void }) {
  const { desk, studentName } = useWriting();
  const { about, groups } = skillsPanel(desk);
  return (
    <Panel title={skillsOf(studentName)} about={about} closeName={LABELS.closePanel} onClose={onClose}>
      {!groups.length && <p>{LABELS.noScores}</p>}
      {groups.map(({ name, count, skills }) => (
        <section key={name}>
          <h3 className={css['group']}>
            {name} <span>{count}</span>
          </h3>
          <ul className={css['skills']}>
            {skills.map(skill => (
              <li key={skill.id} className={css['skill']}>
                <span className={css['name']}>
                  {skill.name}
                  <span className={css['figure']}>{skill.figure}</span>
                </span>
                <span>{skill.change}</span>
                <span className={css['level']} data-level={skill.step}>
                  {skill.word}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Panel>
  );
}
