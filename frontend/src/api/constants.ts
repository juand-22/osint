import type { PersonasResponse } from './types'

export const CODIGO_ANIO_LECTIVO_ACTUAL = '45'

/** Provincias de Ecuador: el código son los dos primeros dígitos de la cédula. */
export const PROVINCIAS: ReadonlyArray<{ codigo: string; nombre: string }> = [
  { codigo: '01', nombre: 'Azuay' },
  { codigo: '02', nombre: 'Bolívar' },
  { codigo: '03', nombre: 'Cañar' },
  { codigo: '04', nombre: 'Carchi' },
  { codigo: '05', nombre: 'Cotopaxi' },
  { codigo: '06', nombre: 'Chimborazo' },
  { codigo: '07', nombre: 'El Oro' },
  { codigo: '08', nombre: 'Esmeraldas' },
  { codigo: '09', nombre: 'Guayas' },
  { codigo: '10', nombre: 'Imbabura' },
  { codigo: '11', nombre: 'Loja' },
  { codigo: '12', nombre: 'Los Ríos' },
  { codigo: '13', nombre: 'Manabí' },
  { codigo: '14', nombre: 'Morona Santiago' },
  { codigo: '15', nombre: 'Napo' },
  { codigo: '16', nombre: 'Pastaza' },
  { codigo: '17', nombre: 'Pichincha' },
  { codigo: '18', nombre: 'Tungurahua' },
  { codigo: '19', nombre: 'Zamora Chinchipe' },
  { codigo: '20', nombre: 'Galápagos' },
  { codigo: '21', nombre: 'Sucumbíos' },
  { codigo: '22', nombre: 'Orellana' },
  { codigo: '23', nombre: 'Santo Domingo de los Tsáchilas' },
  { codigo: '24', nombre: 'Santa Elena' },
]

export const PAGE_SIZES = [25, 50, 100, 200]

export const EMPTY_RESULT: PersonasResponse = {
  data: [],
  total: 0,
  total_capped: false,
  page: 1,
  page_size: 50,
  total_pages: 0,
  has_more: false,
}
