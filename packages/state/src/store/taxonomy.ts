// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Store-scoped taxonomy & hardware registry actions with automatic slice invalidation. */

import type {
  Category,
  ConnectorTypeRecord,
  Location,
  Manufacturer,
  SignalTypeRecord,
  StandTypeRecord,
  Supplier,
  WirelessFamilyRecord,
} from '@stagemanifest/core';
import type { StoreDomainContext } from './context.js';

/** Domain facade for categories, manufacturers, suppliers, locations, and interconnect/stand/RF registries. */
export class StoreTaxonomyActions {
  private readonly ctx: StoreDomainContext;

  constructor(ctx: StoreDomainContext) {
    this.ctx = ctx;
  }

  public async createCategory(
    body: Record<string, unknown>,
  ): Promise<{ readonly category: Category }> {
    const res = await this.ctx.client.taxonomy.createCategory(body);
    await this.ctx.refresh('categories');
    return res;
  }

  public async updateCategory(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly category: Category }> {
    const res = await this.ctx.client.taxonomy.updateCategory(id, body);
    await this.ctx.refresh('categories', 'models');
    return res;
  }

  public async applyCategoryDefaultPorts(id: string): Promise<{ readonly updatedCount: number }> {
    const res = await this.ctx.client.taxonomy.applyCategoryDefaultPorts(id);
    await this.ctx.refresh('models');
    return res;
  }

  public async deleteCategory(id: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteCategory(id);
    await this.ctx.refresh('categories');
  }

  public async createManufacturer(
    body: Record<string, unknown>,
  ): Promise<{ readonly manufacturer: Manufacturer }> {
    const res = await this.ctx.client.taxonomy.createManufacturer(body);
    await this.ctx.refresh('manufacturers');
    return res;
  }

  public async updateManufacturer(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly manufacturer: Manufacturer }> {
    const res = await this.ctx.client.taxonomy.updateManufacturer(id, body);
    await this.ctx.refresh('manufacturers');
    return res;
  }

  public async deleteManufacturer(id: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteManufacturer(id);
    await this.ctx.refresh('manufacturers');
  }

  public async createSupplier(
    body: Record<string, unknown>,
  ): Promise<{ readonly supplier: Supplier }> {
    const res = await this.ctx.client.taxonomy.createSupplier(body);
    await this.ctx.refresh('suppliers');
    return res;
  }

  public async updateSupplier(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly supplier: Supplier }> {
    const res = await this.ctx.client.taxonomy.updateSupplier(id, body);
    await this.ctx.refresh('suppliers');
    return res;
  }

  public async deleteSupplier(id: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteSupplier(id);
    await this.ctx.refresh('suppliers');
  }

  public async createLocation(
    body: Record<string, unknown>,
  ): Promise<{ readonly location: Location }> {
    const res = await this.ctx.client.taxonomy.createLocation(body);
    await this.ctx.refresh('locations');
    return res;
  }

  public async updateLocation(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly location: Location }> {
    const res = await this.ctx.client.taxonomy.updateLocation(id, body);
    await this.ctx.refresh('locations');
    return res;
  }

  public async deleteLocation(id: string, mergeBulkIntoLocationId?: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteLocation(id, mergeBulkIntoLocationId);
    await this.ctx.refresh('locations', 'units');
  }

  public async createSignalType(
    body: Record<string, unknown>,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    const res = await this.ctx.client.taxonomy.createSignalType(body);
    await this.ctx.refresh('signalTypes');
    return res;
  }

  public async updateSignalType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    const res = await this.ctx.client.taxonomy.updateSignalType(id, body);
    await this.ctx.refresh('signalTypes');
    return res;
  }

  public async deleteSignalType(id: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteSignalType(id);
    await this.ctx.refresh('signalTypes');
  }

  public async createConnectorType(
    body: Record<string, unknown>,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    const res = await this.ctx.client.taxonomy.createConnectorType(body);
    await this.ctx.refresh('connectorTypes');
    return res;
  }

  public async updateConnectorType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    const res = await this.ctx.client.taxonomy.updateConnectorType(id, body);
    await this.ctx.refresh('connectorTypes');
    return res;
  }

  public async deleteConnectorType(id: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteConnectorType(id);
    await this.ctx.refresh('connectorTypes');
  }

  public async createStandType(
    body: Record<string, unknown>,
  ): Promise<{ readonly standType: StandTypeRecord }> {
    const res = await this.ctx.client.taxonomy.createStandType(body);
    await this.ctx.refresh('standTypes');
    return res;
  }

  public async updateStandType(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly standType: StandTypeRecord }> {
    const res = await this.ctx.client.taxonomy.updateStandType(id, body);
    await this.ctx.refresh('standTypes');
    return res;
  }

  public async deleteStandType(id: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteStandType(id);
    await this.ctx.refresh('standTypes');
  }

  public async createWirelessFamily(
    body: Record<string, unknown>,
  ): Promise<{ readonly wirelessFamily: WirelessFamilyRecord }> {
    const res = await this.ctx.client.taxonomy.createWirelessFamily(body);
    await this.ctx.refresh('wirelessFamilies');
    return res;
  }

  public async updateWirelessFamily(
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ readonly wirelessFamily: WirelessFamilyRecord }> {
    const res = await this.ctx.client.taxonomy.updateWirelessFamily(id, body);
    await this.ctx.refresh('wirelessFamilies');
    return res;
  }

  public async deleteWirelessFamily(id: string): Promise<void> {
    await this.ctx.client.taxonomy.deleteWirelessFamily(id);
    await this.ctx.refresh('wirelessFamilies');
  }
}
