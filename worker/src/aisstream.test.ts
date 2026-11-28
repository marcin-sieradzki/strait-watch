import { describe, expect, it } from 'vitest'
import { parseAisstreamMessage, type DropReason } from './aisstream.ts'

/** A Class A Position Report in the middle of the Kattegat, as aisstream sends it. */
function positionReport(body: Record<string, unknown> = {}) {
  const fields = {
    MessageID: 1,
    RepeatIndicator: 0,
    UserID: 219000001,
    Valid: true,
    NavigationalStatus: 0,
    RateOfTurn: 0,
    Sog: 12.3,
    PositionAccuracy: true,
    Latitude: 56.5,
    Longitude: 11.5,
    Cog: 180.5,
    TrueHeading: 181,
    Timestamp: 30,
    ...body,
  }
  return {
    MessageType: 'PositionReport',
    MetaData: { MMSI: fields.UserID, latitude: fields.Latitude, longitude: fields.Longitude },
    Message: { PositionReport: fields },
  }
}

function parse(raw: unknown) {
  const drops: DropReason[] = []
  const messages = parseAisstreamMessage(raw, (reason) => drops.push(reason))
  return { messages, drops }
}

describe('parseAisstreamMessage', () => {
  it('keeps a sound Position Report and reports no drop', () => {
    expect(parse(positionReport())).toEqual({
      messages: [
        {
          kind: 'position',
          mmsi: 219000001,
          lat: 56.5,
          lon: 11.5,
          cog: 180.5,
          sog: 12.3,
          heading: 181,
          navStatus: 0,
        },
      ],
      drops: [],
    })
  })

  it('drops a Position Report whose position is not available', () => {
    expect(parse(positionReport({ Latitude: 91, Longitude: 181 }))).toEqual({
      messages: [],
      drops: ['no-position'],
    })
  })

  it('drops a Position Report outside the Watch Area', () => {
    // Hamburg: a real position, south of the Watch Area.
    expect(parse(positionReport({ Latitude: 53.55, Longitude: 9.99 }))).toEqual({
      messages: [],
      drops: ['outside-watch-area'],
    })
  })

  it('drops a Position Report with an impossible speed over 60 knots', () => {
    expect(parse(positionReport({ Sog: 85 }))).toEqual({
      messages: [],
      drops: ['impossible-speed'],
    })
    // 60 knots is fast but possible (a high-speed craft), and 102.3 means "not available".
    expect(parse(positionReport({ Sog: 60 })).messages).toHaveLength(1)
    expect(parse(positionReport({ Sog: 102.3 })).messages).toMatchObject([{ sog: null }])
  })

  it.each([
    ['a coast station (00 + MID)', 2190001],
    ['a SAR aircraft (111 + MID)', 111219001],
    ['an AIS-SART (970)', 970123456],
    ['an aid to navigation (99 + MID)', 992191234],
    ['too many digits', 2190000011],
    ['zero', 0],
  ])('drops a message whose MMSI is not a ship station: %s', (_, mmsi) => {
    expect(parse(positionReport({ UserID: mmsi }))).toEqual({ messages: [], drops: ['bad-mmsi'] })
  })

  it('keeps ship MMSIs from every MID range, 2xx to 7xx', () => {
    for (const mmsi of [201000000, 265000002, 477123456, 775999999]) {
      expect(parse(positionReport({ UserID: mmsi })).messages).toMatchObject([{ mmsi }])
    }
  })

  it('drops Transponder Facts from a bad MMSI too', () => {
    const raw = {
      MessageType: 'ShipStaticData',
      MetaData: {},
      Message: {
        ShipStaticData: { UserID: 992191234, Valid: true, Name: 'BUOY@@@', Type: 0 },
      },
    }
    expect(parse(raw)).toEqual({ messages: [], drops: ['bad-mmsi'] })
  })

  it('drops a message marked invalid, and one it does not know', () => {
    expect(parse(positionReport({ Valid: false })).drops).toEqual(['invalid'])
    expect(parse({ MessageType: 'BaseStationReport', Message: { BaseStationReport: {} } })).toEqual(
      { messages: [], drops: ['unsupported'] },
    )
  })
})
