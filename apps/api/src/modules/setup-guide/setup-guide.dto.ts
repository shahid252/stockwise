import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PANELS, type Panel, STEP_IDS, type StepId } from './setup-guide.logic';

export class UpdateGuideDto {
  @ApiPropertyOptional({ enum: PANELS })
  @IsOptional()
  @IsIn(PANELS)
  panel?: Panel;

  @ApiPropertyOptional({ enum: STEP_IDS, nullable: true })
  @IsOptional()
  @IsIn([...STEP_IDS, null])
  activeStep?: StepId | null;

  @ApiPropertyOptional({ enum: STEP_IDS })
  @IsOptional()
  @IsIn(STEP_IDS)
  markDone?: StepId;

  @ApiPropertyOptional({ enum: STEP_IDS })
  @IsOptional()
  @IsIn(STEP_IDS)
  unmarkDone?: StepId;
}

export class GuideView {
  panel!: Panel;
  activeStep!: StepId | null;
  steps!: { id: StepId; done: boolean; manual: boolean }[];
  doneCount!: number;
  total!: number;
}
