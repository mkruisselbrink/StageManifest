// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Taxonomy and interconnect registry REST endpoints (categories, manufacturers, locations, etc.). */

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
import type {
  CreateCategoryInput,
  CreateConnectorTypeInput,
  CreateLocationInput,
  CreateManufacturerInput,
  CreateSignalTypeInput,
  CreateStandTypeInput,
  CreateSupplierInput,
  CreateWirelessFamilyInput,
  UpdateCategoryInput,
  UpdateConnectorTypeInput,
  UpdateLocationInput,
  UpdateManufacturerInput,
  UpdateSignalTypeInput,
  UpdateStandTypeInput,
  UpdateSupplierInput,
  UpdateWirelessFamilyInput,
} from '../api-requests.js';
import type { ApiTransport } from './transport.js';

/** Composed taxonomy & hardware registry API client. */
export class TaxonomyApi {
  private readonly transport: ApiTransport;

  constructor(transport: ApiTransport) {
    this.transport = transport;
  }

  public listCategories(): Promise<{ readonly categories: readonly Category[] }> {
    return this.transport.request('GET', '/api/categories');
  }

  public createCategory(body: CreateCategoryInput): Promise<{ readonly category: Category }> {
    return this.transport.request('POST', '/api/categories', body);
  }

  public updateCategory(
    id: string,
    body: UpdateCategoryInput,
  ): Promise<{ readonly category: Category }> {
    return this.transport.request('PATCH', `/api/categories/${encodeURIComponent(id)}`, body);
  }

  public applyCategoryDefaultPorts(id: string): Promise<{ readonly updatedCount: number }> {
    return this.transport.request(
      'POST',
      `/api/categories/${encodeURIComponent(id)}/apply-default-ports`,
    );
  }

  public deleteCategory(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/categories/${encodeURIComponent(id)}`);
  }

  public listManufacturers(): Promise<{ readonly manufacturers: readonly Manufacturer[] }> {
    return this.transport.request('GET', '/api/manufacturers');
  }

  public createManufacturer(
    body: CreateManufacturerInput,
  ): Promise<{ readonly manufacturer: Manufacturer }> {
    return this.transport.request('POST', '/api/manufacturers', body);
  }

  public updateManufacturer(
    id: string,
    body: UpdateManufacturerInput,
  ): Promise<{ readonly manufacturer: Manufacturer }> {
    return this.transport.request('PATCH', `/api/manufacturers/${encodeURIComponent(id)}`, body);
  }

  public deleteManufacturer(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/manufacturers/${encodeURIComponent(id)}`);
  }

  public listSuppliers(): Promise<{ readonly suppliers: readonly Supplier[] }> {
    return this.transport.request('GET', '/api/suppliers');
  }

  public createSupplier(body: CreateSupplierInput): Promise<{ readonly supplier: Supplier }> {
    return this.transport.request('POST', '/api/suppliers', body);
  }

  public updateSupplier(
    id: string,
    body: UpdateSupplierInput,
  ): Promise<{ readonly supplier: Supplier }> {
    return this.transport.request('PATCH', `/api/suppliers/${encodeURIComponent(id)}`, body);
  }

  public deleteSupplier(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/suppliers/${encodeURIComponent(id)}`);
  }

  public listLocations(): Promise<{ readonly locations: readonly Location[] }> {
    return this.transport.request('GET', '/api/locations');
  }

  public createLocation(body: CreateLocationInput): Promise<{ readonly location: Location }> {
    return this.transport.request('POST', '/api/locations', body);
  }

  public updateLocation(
    id: string,
    body: UpdateLocationInput,
  ): Promise<{ readonly location: Location }> {
    return this.transport.request('PATCH', `/api/locations/${encodeURIComponent(id)}`, body);
  }

  public deleteLocation(id: string, mergeBulkIntoLocationId?: string): Promise<void> {
    const q = mergeBulkIntoLocationId
      ? `?mergeBulkIntoLocationId=${encodeURIComponent(mergeBulkIntoLocationId)}`
      : '';
    return this.transport.request('DELETE', `/api/locations/${encodeURIComponent(id)}${q}`);
  }

  public listSignalTypes(): Promise<{ readonly signalTypes: readonly SignalTypeRecord[] }> {
    return this.transport.request('GET', '/api/signal-types');
  }

  public createSignalType(
    body: CreateSignalTypeInput,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    return this.transport.request('POST', '/api/signal-types', body);
  }

  public updateSignalType(
    id: string,
    body: UpdateSignalTypeInput,
  ): Promise<{ readonly signalType: SignalTypeRecord }> {
    return this.transport.request('PATCH', `/api/signal-types/${encodeURIComponent(id)}`, body);
  }

  public deleteSignalType(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/signal-types/${encodeURIComponent(id)}`);
  }

  public listConnectorTypes(): Promise<{
    readonly connectorTypes: readonly ConnectorTypeRecord[];
  }> {
    return this.transport.request('GET', '/api/connector-types');
  }

  public createConnectorType(
    body: CreateConnectorTypeInput,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    return this.transport.request('POST', '/api/connector-types', body);
  }

  public updateConnectorType(
    id: string,
    body: UpdateConnectorTypeInput,
  ): Promise<{ readonly connectorType: ConnectorTypeRecord }> {
    return this.transport.request('PATCH', `/api/connector-types/${encodeURIComponent(id)}`, body);
  }

  public deleteConnectorType(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/connector-types/${encodeURIComponent(id)}`);
  }

  public listStandTypes(): Promise<{ readonly standTypes: readonly StandTypeRecord[] }> {
    return this.transport.request('GET', '/api/stand-types');
  }

  public createStandType(
    body: CreateStandTypeInput,
  ): Promise<{ readonly standType: StandTypeRecord }> {
    return this.transport.request('POST', '/api/stand-types', body);
  }

  public updateStandType(
    id: string,
    body: UpdateStandTypeInput,
  ): Promise<{ readonly standType: StandTypeRecord }> {
    return this.transport.request('PATCH', `/api/stand-types/${encodeURIComponent(id)}`, body);
  }

  public deleteStandType(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/stand-types/${encodeURIComponent(id)}`);
  }

  public listWirelessFamilies(): Promise<{
    readonly wirelessFamilies: readonly WirelessFamilyRecord[];
  }> {
    return this.transport.request('GET', '/api/wireless-families');
  }

  public createWirelessFamily(
    body: CreateWirelessFamilyInput,
  ): Promise<{ readonly wirelessFamily: WirelessFamilyRecord }> {
    return this.transport.request('POST', '/api/wireless-families', body);
  }

  public updateWirelessFamily(
    id: string,
    body: UpdateWirelessFamilyInput,
  ): Promise<{ readonly wirelessFamily: WirelessFamilyRecord }> {
    return this.transport.request(
      'PATCH',
      `/api/wireless-families/${encodeURIComponent(id)}`,
      body,
    );
  }

  public deleteWirelessFamily(id: string): Promise<void> {
    return this.transport.request('DELETE', `/api/wireless-families/${encodeURIComponent(id)}`);
  }
}
