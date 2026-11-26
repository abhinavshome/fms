import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';

export type SopDatabase = {
  manyOrNone<T = unknown>(query: string, values?: unknown): Promise<T[]>;
  one<T = unknown>(query: string, values?: unknown): Promise<T>;
};

const createSopSchema = z.object({
  title: z.string().optional(),
  name: z.string().optional(),
  objective: z.string(),
  scope: z.string(),
  accountabilityId: z.number().int().positive().optional(),
  accountabilityRoleId: z.number().int().positive().optional(),
  responsibilityIds: z.array(z.number().int().positive()).optional().default([]),
  sections: z
    .array(
      z.object({
        label: z.string(),
        steps: z.array(z.string())
      })
    )
    .optional()
    .default([])
});

function normalizeCreateSopPayload(body: unknown) {
  const payload = createSopSchema.parse(body);
  const title = (payload.title ?? payload.name ?? '').trim();
  const objective = payload.objective.trim();
  const scope = payload.scope.trim();
  const accountabilityId = payload.accountabilityId ?? payload.accountabilityRoleId;
  const responsibilityIds = payload.responsibilityIds;
  const sections = payload.sections.map((section) => ({
    label: section.label.trim(),
    steps: section.steps.map((step) => step.trim()).filter(Boolean)
  }));

  if (!title || !objective || !scope || !accountabilityId) {
    throw new Error('Name, objective, scope, and accountabilityRoleId are required.');
  }

  if (sections.some((section) => !section.label || section.steps.length === 0)) {
    throw new Error('Each section must include a label and at least one step.');
  }

  return { title, objective, scope, accountabilityId, responsibilityIds, sections };
}

export function createSopsRouter(database: SopDatabase = db) {
  const router = Router();

  router.get('/roles', async (_request, response) => {
    const roles = await database.manyOrNone('SELECT id, name FROM roles ORDER BY name');
    response.json({ roles });
  });

  router.get("/", async (_request, response) => {
    const sops = await database.manyOrNone(
      `SELECT s.*, r.name AS accountability_role_name,
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', section.id, 'label', section.description,
             'steps', COALESCE((SELECT json_agg(step.description ORDER BY step.serial_num)
                                FROM sop_steps step WHERE step.sop_section_id = section.id), '[]'::json)
           ) ORDER BY section.serial_num)
           FROM sop_sections section WHERE section.sop_id = s.id
         ), '[]'::json) AS sections
       FROM sops s LEFT JOIN roles r ON r.id = s.accountability_role_id
       ORDER BY s.created_at DESC, s.id DESC`
    );
    response.json(sops);
  });

  router.post("/", async (request, response) => {
    try {
      const { title, objective, scope, accountabilityId, responsibilityIds, sections } = normalizeCreateSopPayload(request.body);
      const hasDetails = responsibilityIds.length > 0 || sections.length > 0;

      if (!hasDetails) {
        const newSop = await database.one(
          `
            INSERT INTO sops (name, objective, scope, accountability_role_id)
            VALUES ($1, $2, $3, $4)
            RETURNING id, name, accountability_role_id
          `,
          [title, objective, scope, accountabilityId]
        );
        response.status(201).json(newSop);
        return;
      }

      const sectionRows = sections.map((section, index) => ({
        serial_num: index + 1,
        description: section.label
      }));
      const stepRows = sections.flatMap((section, sectionIndex) =>
        section.steps.map((step, stepIndex) => ({
          section_serial_num: sectionIndex + 1,
          step_serial_num: stepIndex + 1,
          description: step
        }))
      );

      const newSop = await database.one(
        `
          WITH new_sop AS (
            INSERT INTO sops (name, objective, scope, accountability_role_id)
            VALUES ($1, $2, $3, $4)
            RETURNING id, name, accountability_role_id
          ),
          new_responsibilities AS (
            INSERT INTO sop_responsibilities (sop_id, role_id)
            SELECT new_sop.id, role_id
            FROM new_sop
            CROSS JOIN UNNEST($5::int[]) AS roles(role_id)
          ),
          new_sections AS (
            INSERT INTO sop_sections (sop_id, serial_num, description)
            SELECT new_sop.id, section.serial_num, section.description
            FROM new_sop
            CROSS JOIN jsonb_to_recordset($6::jsonb) AS section(serial_num int, description text)
            RETURNING id, serial_num
          ),
          new_steps AS (
            INSERT INTO sop_steps (sop_section_id, serial_num, description)
            SELECT new_sections.id, step.step_serial_num, step.description
            FROM new_sections
            INNER JOIN jsonb_to_recordset($7::jsonb) AS step(section_serial_num int, step_serial_num int, description text)
              ON new_sections.serial_num = step.section_serial_num
          )
          SELECT id, name, accountability_role_id
          FROM new_sop
        `,
        [title, objective, scope, accountabilityId, responsibilityIds, JSON.stringify(sectionRows), JSON.stringify(stepRows)]
      );

      response.status(201).json(newSop);
    } catch (error) {
      const message =
        error instanceof z.ZodError
          ? 'Name, objective, scope, and accountabilityRoleId are required.'
          : error instanceof Error
            ? error.message
            : 'Unable to create SOP.';
      response.status(400).json({ error: message });
    }
  });

  return router;
}

export const sopsRouter = createSopsRouter();
