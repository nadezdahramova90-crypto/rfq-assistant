import { useApp } from '../lib/store'

/**
 * Шаг 3: Проверка и редактирование параметров платы.
 */
export default function ParametersPanel() {
  const { params, setParams, matchResultExt } = useApp()

  if (!params) return null

  const update = (patch: Partial<typeof params>) => {
    setParams({ ...params, ...patch })
  }

  const hints: string[] = []
  if (params.xOut) {
    hints.push('ℹ️ X-Out YES: цена обычно ниже, но возможен брак.')
  }
  if (Math.abs(params.thickness - 1.5) < 0.1) {
    hints.push('ℹ️ Толщина 1.5 мм — ZXH будет исключён из списка (они делают 1.6 мм).')
  }
  if (params.isIpcClass3) {
    hints.push('ℹ️ IPC Class 3. Добавлены высокотехнологичные заводы.')
  }
  if (params.isSolderMask01) {
    hints.push('ℹ️ Min solder mask 0.1. Учтена узкая маска.')
  }
  if (
    (params.material.toLowerCase() === 'алюминий' || params.material.toLowerCase() === 'al') &&
    params.layers <= 2
  ) {
    hints.push('ℹ️ Алюминиевая плата, 1 слой. Рекомендуем XJY (добавьте +5 дней к сроку).')
  }
  if (params.orderType === 'repeat') {
    hints.push('ℹ️ Повторный заказ. Проверьте ERP и сравните цену.')
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-4">
      <h2 className="text-base font-semibold text-[#0f172a]">
        Шаг 3. Проверьте параметры платы
      </h2>
      <p className="text-xs text-gray-500">
        Система автоматически извлекла параметры из файла. Проверьте и при необходимости исправьте.
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Тип заказа</label>
          <select
            value={params.orderType}
            onChange={(e) => update({ orderType: e.target.value as 'new' | 'repeat' })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="new">Новый</option>
            <option value="repeat">Повторный</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Номер заказа</label>
          <input
            type="text"
            value={params.orderNumber}
            onChange={(e) => update({ orderNumber: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            placeholder="—"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Материал</label>
          <select
            value={params.material}
            onChange={(e) => update({ material: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="FR4">FR4</option>
            <option value="AL">AL (алюминий)</option>
            <option value="FR4 High TG">FR4 High TG</option>
            <option value="Rogers">Rogers</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Количество слоёв</label>
          <select
            value={params.layers}
            onChange={(e) => update({ layers: parseInt(e.target.value) || 2 })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            {[1, 2, 4, 6, 8, 10, 12].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Толщина платы, мм</label>
          <input
            type="number"
            step="0.1"
            min="0.2"
            max="6.0"
            value={params.thickness}
            onChange={(e) => update({ thickness: parseFloat(e.target.value) || 1.6 })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Площадь, кв.м</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={params.area}
            onChange={(e) => update({ area: parseFloat(e.target.value) || 0 })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">X-Out</label>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => update({ xOut: false })}
              className={`rounded-md px-5 py-2 text-sm font-medium transition ${
                !params.xOut
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              NO
            </button>
            <button
              type="button"
              onClick={() => update({ xOut: true })}
              className={`rounded-md px-5 py-2 text-sm font-medium transition ${
                params.xOut
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              YES
            </button>
          </div>
        </div>
        <div className="sm:col-span-2 lg:col-span-1">
          <label className="block text-xs font-medium text-gray-600 mb-1">Сложность</label>
          <div className="flex flex-col gap-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(params.isIpcClass3)}
                onChange={(e) =>
                  update({
                    isIpcClass3: e.target.checked,
                    isComplex: e.target.checked || Boolean(params.isSolderMask01),
                  })
                }
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">IPC Class 3</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(params.isSolderMask01)}
                onChange={(e) =>
                  update({
                    isSolderMask01: e.target.checked,
                    isComplex: Boolean(params.isIpcClass3) || e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">Min solder mask 0.1</span>
            </label>
            <p className="text-xs text-gray-400">Можно выбрать оба, один или ни одного</p>
          </div>
        </div>
      </div>

      {hints.length > 0 && (
        <div className="space-y-1">
          {hints.map((h, i) => (
            <p key={i} className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">{h}</p>
          ))}
        </div>
      )}

      {params.notesRaw && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-gray-400 hover:text-gray-600">
            Просмотр исходных данных
          </summary>
          <pre className="mt-1 max-h-32 overflow-auto rounded bg-gray-50 p-2 text-xs text-gray-500">
            {params.notesRaw}
          </pre>
        </details>
      )}
    </div>
  )
}