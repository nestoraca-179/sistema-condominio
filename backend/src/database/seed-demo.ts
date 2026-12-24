import { EntityManager } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Role } from '../common/enums/roles.enum';
import { User } from '../modules/users/user.entity';
import { Condominium } from '../modules/condominiums/condominium.entity';
import { Building, BuildingType } from '../modules/buildings/building.entity';
import { Unit } from '../modules/buildings/unit.entity';
import { Currency, Fee, FeeApplyScope, FeeType } from '../modules/fees/fee.entity';
import { Debt, DebtStatus } from '../modules/debts/debt.entity';
import { Notice, NoticeTargetType } from '../modules/notices/notice.entity';
import { ExchangeRate } from '../modules/exchange-rates/exchange-rate.entity';

export async function seedDemoData(manager: EntityManager, password: string) {
  const hash = await bcrypt.hash(password, 12);
  const condominium = await manager.save(Condominium, {
    name: 'Condominio Demostracion',
    rif: 'J-DEMO-0001',
    address: 'Direccion ficticia de demostracion',
  });
  const users = await manager.save(User, [
    { username: 'admin-demo', email: 'admin@example.test', full_name: 'Administrador Demo', role: Role.ADMIN, condominium_id: condominium.id, password_hash: hash },
    { username: 'contador-demo', email: 'contador@example.test', full_name: 'Contador Demo', role: Role.ACCOUNTANT, condominium_id: condominium.id, password_hash: hash },
    { username: 'residente-demo', email: 'residente@example.test', full_name: 'Residente Demo', role: Role.RESIDENT, condominium_id: condominium.id, password_hash: hash },
  ]);
  condominium.admin_user_id = users[0].id;
  await manager.save(Condominium, condominium);
  const building = await manager.save(Building, {
    condominium_id: condominium.id, name: 'Torre Demo', type: BuildingType.TOWER,
  });
  const unit = await manager.save(Unit, {
    building_id: building.id, unit_number: '101', floor: '1', owner_id: users[2].id,
  });
  const today = new Date();
  const due = new Date(today);
  due.setUTCDate(due.getUTCDate() + 30);
  const effectiveDate = today.toISOString().slice(0, 10);
  const dueDate = due.toISOString().slice(0, 10);
  const fee = await manager.save(Fee, {
    condominium_id: condominium.id, name: 'Cuota de demostracion', type: FeeType.ORDINARY,
    currency: Currency.VES, amount_ves: 1500, amount_original: 1500, exchange_rate: 1,
    start_date: effectiveDate, due_date: dueDate, applies_to: FeeApplyScope.CONDOMINIUM,
  });
  await manager.save(Debt, {
    unit_id: unit.id, fee_id: fee.id, original_amount_ves: 1500,
    status: DebtStatus.PENDING, due_date: dueDate,
  });
  await manager.save(Notice, {
    condominium_id: condominium.id, title: 'Bienvenidos a la demostracion',
    content: 'Todos los datos de este condominio son ficticios.',
    target_type: NoticeTargetType.ALL, sent_by: users[0].id,
  });
  await manager.save(ExchangeRate, {
    rate: 50, effective_date: effectiveDate, registered_by: users[1].id,
  });
}
